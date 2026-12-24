use egit_core::{bind_account, hosting, repo_account, repo_profile};
use std::process::Command;

#[test]
fn separate_profiles_per_checkout() {
    // Run in a child so neither other tests nor the developer's settings are affected.
    if std::env::var_os("EGIT_BINDING_TEST_DIR").is_none() {
        let temp = tempfile::tempdir().unwrap();
        let mut child = Command::new(std::env::current_exe().unwrap());
        for key in [
            "APPDATA",
            "HOME",
            "XDG_CONFIG_HOME",
            "EGIT_BINDING_TEST_DIR",
        ] {
            child.env(key, temp.path());
        }
        for kind in ["GITHUB", "GITLAB", "FORGEJO"] {
            child.env(format!("EGIT_{kind}_TOKEN"), "offline");
            child.env_remove(format!("EGIT_{kind}_URL"));
            child.env_remove(format!("EGIT_{kind}_CLIENT_ID"));
        }
        assert!(child.status().unwrap().success());
        return;
    }
    let temp = tempfile::tempdir().unwrap();
    let git = |path: &str, args: &[&str]| {
        assert!(Command::new("git")
            .current_dir(path)
            .args(args)
            .status()
            .unwrap()
            .success());
    };
    let accounts = ["gitlab:work", "gitlab:personal"];
    for id in accounts {
        hosting(
            id,
            "",
            "configure",
            "https://git.example.test",
            "test-client",
            "",
        )
        .unwrap();
    }
    let paths = accounts.map(|id| {
        let dir = temp.path().join(id.split_once(':').unwrap().1);
        std::fs::create_dir(&dir).unwrap();
        let path = dir.to_str().unwrap();
        git(path, &["init", "-q"]);
        git(
            path,
            &[
                "remote",
                "add",
                "origin",
                "https://git.example.test/team/sub/project.git",
            ],
        );
        bind_account(path, id).unwrap();
        path.to_owned()
    });
    for (path, id) in paths.iter().zip(accounts) {
        let profile = repo_profile(path).unwrap();
        assert_eq!(profile.provider, id);
        assert!(profile.explicit);
        assert_eq!(profile.project, "team/sub/project");
        assert!(bind_account(path, "github").is_err());
    }
    git(
        &paths[0],
        &[
            "remote",
            "set-url",
            "origin",
            "git@other.example.test:team/sub/project.git",
        ],
    );
    assert_eq!(repo_account(&paths[0]).unwrap(), "");
    assert_eq!(repo_account(&paths[1]).unwrap(), accounts[1]);
    bind_account(&paths[1], "").unwrap();
    assert_eq!(repo_account(&paths[1]).unwrap(), "");
}
