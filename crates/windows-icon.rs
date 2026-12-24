fn main() {
    #[cfg(windows)]
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let package = std::env::var("CARGO_PKG_NAME").unwrap();
        let bin = if package == "egit-core" {
            "egit"
        } else {
            "egit-tui"
        };
        println!("cargo:rerun-if-changed=../gui/icons/icon.ico");
        println!("cargo:rerun-if-changed=../egit.rc");
        let version = env!("CARGO_PKG_VERSION");
        let fields = format!("EGIT_VERSION={},0", version.replace('.', ","));
        let text = format!("EGIT_VERSION_TEXT=\"{version}\"");
        embed_resource::compile_for("../egit.rc", [bin], [fields.as_str(), text.as_str()])
            .manifest_required()
            .expect("Не удалось встроить значок EGit");
    }
}
