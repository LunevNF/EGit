use serde_json::Value;
use std::process::Command;

#[test]
fn executable_choice_is_shared_validated_and_resettable() {
    let profile = tempfile::tempdir().unwrap();
    let cli = || {
        let mut cmd = Command::new(env!("CARGO_BIN_EXE_egit"));
        cmd.current_dir(profile.path())
            .env("APPDATA", profile.path())
            .env("XDG_CONFIG_HOME", profile.path())
            .env("HOME", profile.path())
            .env_remove("EGIT_GIT");
        cmd
    };
    let read = |cmd: &mut Command| -> Value {
        let out = cmd.output().unwrap();
        assert!(
            out.status.success(),
            "{}",
            String::from_utf8_lossy(&out.stderr)
        );
        serde_json::from_slice(&out.stdout).unwrap()
    };
    let auto = read(cli().arg("git-info"));
    assert_eq!(auto["source"], "auto");
    let path = auto["path"].as_str().unwrap();
    assert!(std::path::Path::new(path).is_absolute());
    assert!(!auto["version"].as_str().unwrap().is_empty());
    assert_eq!(read(cli().args(["git-check", path]))["source"], "custom");
    assert_eq!(read(cli().arg("git-info")), auto);
    let saved = read(cli().args(["git-save", path]));
    assert_eq!(saved["source"], "custom");
    assert_eq!(read(cli().env("PATH", "").arg("git-info")), saved);
    for input in ["", "git", "git.exe", "--version", "git --help"] {
        assert!(!cli()
            .args(["git-save", input])
            .output()
            .unwrap()
            .status
            .success());
    }
    assert_eq!(read(cli().arg("git-info")), saved);
    assert_eq!(
        read(cli().env("EGIT_GIT", path).arg("git-info"))["source"],
        "env"
    );
    assert!(!cli()
        .env("EGIT_GIT", path)
        .arg("git-auto")
        .output()
        .unwrap()
        .status
        .success());
    assert_eq!(read(cli().arg("git-auto")), auto);
    assert_eq!(read(cli().arg("git-info")), auto);
    #[cfg(target_os = "linux")]
    if std::path::Path::new("/usr/bin/git").is_file() {
        assert_eq!(
            read(cli().env("PATH", ".").arg("git-info"))["path"],
            "/usr/bin/git"
        );
    }
    #[cfg(windows)]
    if std::path::Path::new(r"C:\Program Files\Git\cmd\git.exe").is_file() {
        assert_eq!(
            read(cli().env("PATH", ".").arg("git-info"))["source"],
            "auto"
        );
    }
}
