use crate::{audit_model::Category, catalog};
use std::path::{Component, Path};

// Git reports paths relative to each worktree. Only measure regular files.
// A deleted path, submodule, or link must not contribute the size of its target.
pub(super) fn size(root: &Path, name: &str) -> Option<u64> {
    let mut path = root.to_owned();
    let mut parts = Path::new(name).components().peekable();
    while let Some(part) = parts.next() {
        let Component::Normal(segment) = part else {
            return None;
        };
        path.push(segment);
        let meta = path.symlink_metadata().ok()?;
        if catalog::linked(&meta) {
            return None;
        }
        if parts.peek().is_none() {
            return meta.is_file().then_some(meta.len());
        }
        if !meta.is_dir() {
            return None;
        }
    }
    None
}

// Assign exactly one category. A data file can be a valuable test fixture;
// grouping it is not evidence that it is safe to remove or ignore.
pub(super) fn classify(name: &str) -> (Category, Option<&str>) {
    use Category::*;
    let (dir, file) = name.rsplit_once('/').unwrap_or(("", name));
    let ext = file
        .rsplit_once('.')
        .map_or("", |(_, ext)| ext)
        .to_ascii_lowercase();
    let mut end = 0;
    for part in dir.split('/') {
        end += part.len();
        match part.to_ascii_lowercase().as_str() {
            ".venv" | "__pycache__" | ".cache" | ".pytest_cache" | ".ruff_cache"
            | ".mypy_cache" | ".gradle" | "node_modules" | ".triton" | ".tox" | ".nuxt"
            | ".turbo" => return (Cache, Some(&dir[..end])),
            "obj" | "target" | "build" | "dist" | "out" | ".next" | "coverage" | "cmakefiles"
            | "artifacts" => return (Build, Some(&dir[..end])),
            _ => {}
        }
        end += 1;
    }
    let parent = Some(dir);
    match ext.as_str() {
        "o" | "obj" | "pdb" | "dll" | "so" | "dylib" | "class" | "exe" | "cubin" | "ptx"
        | "ttir" | "ttgir" | "fatbin" | "whl" | "lib" | "a" => (Build, parent),
        "pyc" | "pyo" | "tmp" | "cache" | "tsbuildinfo" => (Cache, parent),
        "npz" | "npy" | "gguf" | "pt" | "pth" | "safetensors" | "onnx" | "ckpt" | "parquet"
        | "h5" | "csv" | "jsonl" | "arrow" | "tflite" => (Data, None),
        "log" | "trace" | "etl" | "prof" | "nsys-rep" | "ncu-rep" => (Logs, None),
        "rs" | "py" | "pyi" | "c" | "cpp" | "h" | "cc" | "hpp" | "cu" | "cuh" | "cs" | "fs"
        | "go" | "js" | "jsx" | "mjs" | "ts" | "tsx" | "html" | "css" | "vue" | "java" | "kt"
        | "swift" | "php" | "rb" | "sh" | "ps1" | "cmd" | "sql" | "ipynb" => (Source, None),
        "json" | "yaml" | "yml" | "toml" | "ini" | "xml" | "md" | "txt" | "rst" | "cfg"
        | "conf" | "csproj" => (Config, None),
        _ => (Other, None),
    }
}

#[test]
fn separates_research_from_generated_files() {
    use Category::*;
    assert_eq!(classify("exp/v1/model.npz"), (Data, None));
    assert_eq!(classify("exp/v1/train.cu"), (Source, None));
    assert_eq!(classify("bench/trace.log"), (Logs, None));
    assert_eq!(classify("GPU/test.CUBIN"), (Build, Some("GPU")));
    assert_eq!(classify("тест/out/debug/file.o"), (Build, Some("тест/out")));
    assert_eq!(
        classify("a/__pycache__/test.pyc"),
        (Cache, Some("a/__pycache__"))
    );
}
