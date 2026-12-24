[English](#english) | [Русский](#russian)

<a id="english"></a>

# Rust dependency inventory

This report covers Cargo.lock for all targets, including test and build dependencies. An individual binary may contain fewer components. EGit has its own license.

Verified 563 crates.io archives against SHA-256 checksums. Each package has an archived or supplemental document. Document counts include nested files and do not establish license compliance.

Supplemental texts in licenses/ are pinned to upstream revisions and verified by SHA-256. The selectors header points to [Mozilla's MPL 2.0 text](https://www.mozilla.org/media/MPL/2.0/index.f75d2927d3c1.txt).

See the [distribution audit](audit-distribution.md) to regenerate this report and the notices.

<a id="russian"></a>

# Состав зависимостей Rust

Отчёт собран из Cargo.lock всех целевых ОС, включая тестовые и сборочные зависимости. Состав конкретного исполняемого файла может быть уже. Лицензия EGit здесь не определяется.

Проверка SHA-256 охватила все архивы crates.io (563). Для каждого пакета найден документ в архиве или добавлен отдельный текст. Число документов учитывает вложенные файлы и не означает проверку всех условий.

Дополнительные тексты в licenses/ привязаны к ревизиям исходного кода и проверяются по SHA-256. В заголовке selectors указана [лицензия MPL 2.0 от Mozilla](https://www.mozilla.org/media/MPL/2.0/index.f75d2927d3c1.txt).

Повторная сборка отчёта и текстов уведомлений описана в [аудите](audit-distribution.md).

| Cargo.toml declaration / Декларация в Cargo.toml | Package versions / Версий пакетов |
|---|---:|
| (MIT OR Apache-2.0) AND Unicode-3.0 | 1 |
| 0BSD OR MIT OR Apache-2.0 | 1 |
| Apache-2.0 | 4 |
| Apache-2.0 / MIT | 1 |
| Apache-2.0 AND MIT | 1 |
| Apache-2.0 OR BSL-1.0 | 1 |
| Apache-2.0 OR MIT | 49 |
| Apache-2.0 WITH LLVM-exception | 1 |
| Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | 5 |
| Apache-2.0/MIT | 5 |
| BSD-2-Clause OR Apache-2.0 OR MIT | 2 |
| BSD-3-Clause | 3 |
| BSD-3-Clause AND MIT | 1 |
| BSD-3-Clause OR MIT OR Apache-2.0 | 2 |
| BSD-3-Clause/MIT | 1 |
| CC0-1.0 OR MIT-0 OR Apache-2.0 | 1 |
| ISC | 2 |
| MIT | 145 |
| MIT OR Apache-2.0 | 266 |
| MIT OR Apache-2.0 OR LGPL-2.1-or-later | 2 |
| MIT OR Apache-2.0 OR Zlib | 2 |
| MIT OR Zlib OR Apache-2.0 | 2 |
| MIT/Apache-2.0 | 19 |
| MPL-2.0 | 5 |
| Unicode-3.0 | 18 |
| Unlicense OR MIT | 4 |
| Unlicense/MIT | 2 |
| Zlib | 2 |
| Zlib OR Apache-2.0 OR MIT | 15 |

| Package / Пакет | Revision / Ревизия | Supplement / Дополнительный текст |
|---|---|---|
| alloc-stdlib 0.3.0 | [Source / Источник](https://github.com/dropbox/rust-alloc-no-stdlib/blob/0a81fd6928ea3b33c8cd484aa4575d50ffb98012/LICENSE) | [licenses/rust-alloc-no-stdlib.txt](../licenses/rust-alloc-no-stdlib.txt) |
| block2 0.6.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/b4167b582b2f75f9a1be75495c41b765344fd03c/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| dispatch2 0.3.1 | [Source / Источник](https://github.com/madsmtm/objc2/blob/8852b424193ca41602281b3d7540d7c8ed51e49a/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| dlopen2 0.8.2 | [Source / Источник](https://github.com/OpenByteDev/dlopen2/blob/cc80e4a0a90d499b677fdf7743699b4b3a43a989/LICENSE) | [licenses/dlopen2.txt](../licenses/dlopen2.txt) |
| dlopen2_derive 0.4.3 | [Source / Источник](https://github.com/OpenByteDev/dlopen2/blob/cc80e4a0a90d499b677fdf7743699b4b3a43a989/LICENSE) | [licenses/dlopen2.txt](../licenses/dlopen2.txt) |
| jni 0.22.5 | [Source / Источник](https://github.com/jni-rs/jni-rs/blob/f396f5a9d21583e62df38d78bb66b705167bdde3/LICENSE-MIT) | [licenses/jni-rs.txt](../licenses/jni-rs.txt) |
| jni-macros 0.22.5 | [Source / Источник](https://github.com/jni-rs/jni-rs/blob/f396f5a9d21583e62df38d78bb66b705167bdde3/LICENSE-MIT) | [licenses/jni-rs.txt](../licenses/jni-rs.txt) |
| jni-sys-macros 0.4.1 | [Source / Источник](https://github.com/jni-rs/jni-sys/blob/64d77b7a5f119d7b55b4e2c169a4668067ff59e6/LICENSE-MIT) | [licenses/jni-sys.txt](../licenses/jni-sys.txt) |
| libappindicator-sys 0.10.0 | [Source / Источник](https://github.com/tauri-apps/libappindicator-rs/blob/d9cfa26a20f9f1f91869d0253acd7d5adeda9999/LICENSE-MIT) | [licenses/libappindicator-rs.txt](../licenses/libappindicator-rs.txt) |
| ndk 0.9.0 | [Source / Источник](https://github.com/rust-mobile/ndk/blob/49bbbba16c58ff63cb8a0ad0eca5a9fb7ecaec25/LICENSE-MIT) | [licenses/ndk.txt](../licenses/ndk.txt) |
| ndk-context 0.1.1 | [Source / Источник](https://github.com/rust-windowing/android-ndk-rs/blob/10f2ba388fca20f7349996ebae26ccda7a6fda5c/LICENSE-MIT) | [licenses/ndk.txt](../licenses/ndk.txt) |
| ndk-sys 0.6.0+11769913 | [Source / Источник](https://github.com/rust-mobile/ndk/blob/49bbbba16c58ff63cb8a0ad0eca5a9fb7ecaec25/LICENSE-MIT) | [licenses/ndk.txt](../licenses/ndk.txt) |
| objc2 0.6.5 | [Source / Источник](https://github.com/madsmtm/objc2/blob/d7d2fa23ceaa5e6096c923b081040e5d81b3b9df/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-app-kit 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-cloud-kit 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-core-data 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-core-foundation 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-core-graphics 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-core-image 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-core-location 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-core-text 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-encode 4.1.0 | [Source / Источник](https://github.com/madsmtm/objc2/blob/8d214f5477365ffcbcbb7de058c86ed9a518efb7/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-exception-helper 0.1.1 | [Source / Источник](https://github.com/madsmtm/objc2/blob/8d214f5477365ffcbcbb7de058c86ed9a518efb7/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-foundation 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-io-surface 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-quartz-core 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-ui-kit 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-user-notifications 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| objc2-web-kit 0.3.2 | [Source / Источник](https://github.com/madsmtm/objc2/blob/7b1abfd750a2cacaea71d6a56ecfb83cb7de560b/LICENSE.md) | [licenses/objc2.txt](../licenses/objc2.txt) |
| rsqlite-vfs 0.1.1 | [Source / Источник](https://github.com/Spxg/sqlite-wasm-rs/blob/1bb309784f25c401ddf95131dcde4c4cdad7aee7/LICENSE) | [licenses/sqlite-wasm-rs.txt](../licenses/sqlite-wasm-rs.txt) |
| selectors 0.41.0 | [Source / Источник](https://github.com/servo/stylo/blob/34d25f741765a0bdb894f8271852e633299352d8/selectors/lib.rs) | [licenses/MPL-2.0.txt](../licenses/MPL-2.0.txt) |
| webview2-com 0.39.1 | [Source / Источник](https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/LICENSE) | [licenses/webview2-rs.txt](../licenses/webview2-rs.txt) |
| webview2-com-macros 0.8.1 | [Source / Источник](https://github.com/wravery/webview2-rs/blob/dffa41a8a46d3f5565eefbff2de57d38d399f158/LICENSE) | [licenses/webview2-rs.txt](../licenses/webview2-rs.txt) |
| webview2-com-sys 0.39.1 | [Source / Источник](https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/LICENSE) | [licenses/webview2-rs.txt](../licenses/webview2-rs.txt) |
| winapi-i686-pc-windows-gnu 0.4.0 | [Source / Источник](https://github.com/retep998/winapi-rs/blob/9497609ef44cc9bcd16cd2411c0ee6ccaf5483aa/LICENSE-MIT) | [licenses/winapi-rs.txt](../licenses/winapi-rs.txt) |
| winapi-x86_64-pc-windows-gnu 0.4.0 | [Source / Источник](https://github.com/retep998/winapi-rs/blob/9497609ef44cc9bcd16cd2411c0ee6ccaf5483aa/LICENSE-MIT) | [licenses/winapi-rs.txt](../licenses/winapi-rs.txt) |

| Package / Пакет | Version / Версия | Declaration / Декларация | Documents / Документы |
|---|---|---|---:|
| [adler2](https://crates.io/crates/adler2/2.0.1) | 2.0.1 | 0BSD OR MIT OR Apache-2.0 | 3 |
| [aes](https://crates.io/crates/aes/0.8.4) | 0.8.4 | MIT OR Apache-2.0 | 2 |
| [aho-corasick](https://crates.io/crates/aho-corasick/1.1.5) | 1.1.5 | Unlicense OR MIT | 3 |
| [alloc-no-stdlib](https://crates.io/crates/alloc-no-stdlib/3.0.0) | 3.0.0 | BSD-3-Clause | 1 |
| [alloc-stdlib](https://crates.io/crates/alloc-stdlib/0.3.0) | 0.3.0 | BSD-3-Clause | 1 |
| [allocator-api2](https://crates.io/crates/allocator-api2/0.2.22) | 0.2.22 | MIT OR Apache-2.0 | 2 |
| [android_system_properties](https://crates.io/crates/android_system_properties/0.1.7) | 0.1.7 | MIT OR Apache-2.0 | 2 |
| [anyhow](https://crates.io/crates/anyhow/1.0.105) | 1.0.105 | MIT OR Apache-2.0 | 2 |
| [approx](https://crates.io/crates/approx/0.5.1) | 0.5.1 | Apache-2.0 | 1 |
| [ashpd](https://crates.io/crates/ashpd/0.11.1) | 0.11.1 | MIT | 1 |
| [async-broadcast](https://crates.io/crates/async-broadcast/0.7.2) | 0.7.2 | MIT OR Apache-2.0 | 2 |
| [async-channel](https://crates.io/crates/async-channel/2.5.0) | 2.5.0 | Apache-2.0 OR MIT | 2 |
| [async-executor](https://crates.io/crates/async-executor/1.14.1) | 1.14.1 | Apache-2.0 OR MIT | 2 |
| [async-fs](https://crates.io/crates/async-fs/2.3.0) | 2.3.0 | Apache-2.0 OR MIT | 2 |
| [async-io](https://crates.io/crates/async-io/2.7.0) | 2.7.0 | Apache-2.0 OR MIT | 2 |
| [async-lock](https://crates.io/crates/async-lock/3.5.0) | 3.5.0 | Apache-2.0 OR MIT | 2 |
| [async-net](https://crates.io/crates/async-net/2.0.0) | 2.0.0 | Apache-2.0 OR MIT | 2 |
| [async-process](https://crates.io/crates/async-process/2.6.0) | 2.6.0 | Apache-2.0 OR MIT | 2 |
| [async-recursion](https://crates.io/crates/async-recursion/1.2.0) | 1.2.0 | MIT OR Apache-2.0 | 2 |
| [async-signal](https://crates.io/crates/async-signal/0.2.15) | 0.2.15 | Apache-2.0 OR MIT | 2 |
| [async-task](https://crates.io/crates/async-task/4.8.0) | 4.8.0 | Apache-2.0 OR MIT | 2 |
| [async-trait](https://crates.io/crates/async-trait/0.1.92) | 0.1.92 | MIT OR Apache-2.0 | 2 |
| [atk](https://crates.io/crates/atk/0.19.0) | 0.19.0 | MIT | 2 |
| [atk-sys](https://crates.io/crates/atk-sys/0.19.0) | 0.19.0 | MIT | 1 |
| [atomic-waker](https://crates.io/crates/atomic-waker/1.1.2) | 1.1.2 | Apache-2.0 OR MIT | 3 |
| [autocfg](https://crates.io/crates/autocfg/1.5.2) | 1.5.2 | Apache-2.0 OR MIT | 2 |
| [base64](https://crates.io/crates/base64/0.21.7) | 0.21.7 | MIT OR Apache-2.0 | 2 |
| [base64](https://crates.io/crates/base64/0.22.1) | 0.22.1 | MIT OR Apache-2.0 | 2 |
| [base64](https://crates.io/crates/base64/0.23.1) | 0.23.1 | MIT OR Apache-2.0 | 2 |
| [bit-set](https://crates.io/crates/bit-set/0.11.1) | 0.11.1 | Apache-2.0 OR MIT | 2 |
| [bit-vec](https://crates.io/crates/bit-vec/0.10.2) | 0.10.2 | Apache-2.0 OR MIT | 2 |
| [bitflags](https://crates.io/crates/bitflags/2.13.2) | 2.13.2 | MIT OR Apache-2.0 | 2 |
| [block-buffer](https://crates.io/crates/block-buffer/0.10.4) | 0.10.4 | MIT OR Apache-2.0 | 2 |
| [block-buffer](https://crates.io/crates/block-buffer/0.12.3) | 0.12.3 | MIT OR Apache-2.0 | 2 |
| [block-padding](https://crates.io/crates/block-padding/0.3.3) | 0.3.3 | MIT OR Apache-2.0 | 2 |
| [block2](https://crates.io/crates/block2/0.6.2) | 0.6.2 | MIT | 2 |
| [blocking](https://crates.io/crates/blocking/1.7.0) | 1.7.0 | Apache-2.0 OR MIT | 2 |
| [brotli](https://crates.io/crates/brotli/9.1.6) | 9.1.6 | BSD-3-Clause AND MIT | 2 |
| [brotli-decompressor](https://crates.io/crates/brotli-decompressor/6.4.2) | 6.4.2 | BSD-3-Clause/MIT | 1 |
| [bumpalo](https://crates.io/crates/bumpalo/3.20.4) | 3.20.4 | MIT OR Apache-2.0 | 2 |
| [by_address](https://crates.io/crates/by_address/1.2.1) | 1.2.1 | MIT OR Apache-2.0 | 2 |
| [byteorder](https://crates.io/crates/byteorder/1.5.1) | 1.5.1 | Unlicense OR MIT | 3 |
| [bytes](https://crates.io/crates/bytes/1.12.2) | 1.12.2 | MIT | 1 |
| [cairo-rs](https://crates.io/crates/cairo-rs/0.22.11) | 0.22.11 | MIT | 2 |
| [cairo-sys-rs](https://crates.io/crates/cairo-sys-rs/0.22.9) | 0.22.9 | MIT | 1 |
| [camino](https://crates.io/crates/camino/1.2.6) | 1.2.6 | MIT OR Apache-2.0 | 2 |
| [cargo-platform](https://crates.io/crates/cargo-platform/0.3.3) | 0.3.3 | MIT OR Apache-2.0 | 2 |
| [cargo_metadata](https://crates.io/crates/cargo_metadata/0.23.1) | 0.23.1 | MIT | 1 |
| [cargo_toml](https://crates.io/crates/cargo_toml/1.0.1) | 1.0.1 | Apache-2.0 OR MIT | 1 |
| [castaway](https://crates.io/crates/castaway/0.2.4) | 0.2.4 | MIT | 1 |
| [cbc](https://crates.io/crates/cbc/0.1.2) | 0.1.2 | MIT OR Apache-2.0 | 2 |
| [cc](https://crates.io/crates/cc/1.15.0) | 1.15.0 | MIT OR Apache-2.0 | 2 |
| [cesu8](https://crates.io/crates/cesu8/1.1.0) | 1.1.0 | Apache-2.0/MIT | 1 |
| [cfb](https://crates.io/crates/cfb/0.14.0) | 0.14.0 | MIT | 1 |
| [cfg-expr](https://crates.io/crates/cfg-expr/0.20.11) | 0.20.11 | MIT OR Apache-2.0 | 2 |
| [cfg-if](https://crates.io/crates/cfg-if/1.0.5) | 1.0.5 | MIT OR Apache-2.0 | 2 |
| [cfg_aliases](https://crates.io/crates/cfg_aliases/0.2.2) | 0.2.2 | MIT | 1 |
| [chrono](https://crates.io/crates/chrono/0.4.46) | 0.4.46 | MIT OR Apache-2.0 | 1 |
| [cipher](https://crates.io/crates/cipher/0.4.4) | 0.4.4 | MIT OR Apache-2.0 | 2 |
| [combine](https://crates.io/crates/combine/4.6.10) | 4.6.10 | MIT | 1 |
| [compact_str](https://crates.io/crates/compact_str/0.9.1) | 0.9.1 | MIT | 1 |
| [concurrent-queue](https://crates.io/crates/concurrent-queue/2.5.0) | 2.5.0 | Apache-2.0 OR MIT | 2 |
| [const-oid](https://crates.io/crates/const-oid/0.10.3) | 0.10.3 | Apache-2.0 OR MIT | 2 |
| [convert_case](https://crates.io/crates/convert_case/0.10.0) | 0.10.0 | MIT | 1 |
| [cookie](https://crates.io/crates/cookie/0.18.4) | 0.18.4 | MIT OR Apache-2.0 | 2 |
| [core-foundation](https://crates.io/crates/core-foundation/0.10.1) | 0.10.1 | MIT OR Apache-2.0 | 2 |
| [core-foundation-sys](https://crates.io/crates/core-foundation-sys/0.8.7) | 0.8.7 | MIT OR Apache-2.0 | 2 |
| [core-graphics](https://crates.io/crates/core-graphics/0.25.0) | 0.25.0 | MIT OR Apache-2.0 | 3 |
| [core-graphics-types](https://crates.io/crates/core-graphics-types/0.2.0) | 0.2.0 | MIT OR Apache-2.0 | 2 |
| [cpufeatures](https://crates.io/crates/cpufeatures/0.2.17) | 0.2.17 | MIT OR Apache-2.0 | 2 |
| [cpufeatures](https://crates.io/crates/cpufeatures/0.3.2) | 0.3.2 | MIT OR Apache-2.0 | 2 |
| [crc32fast](https://crates.io/crates/crc32fast/1.5.6) | 1.5.6 | MIT OR Apache-2.0 | 2 |
| [critical-section](https://crates.io/crates/critical-section/1.2.0) | 1.2.0 | MIT OR Apache-2.0 | 2 |
| [crossbeam-channel](https://crates.io/crates/crossbeam-channel/0.5.17) | 0.5.17 | MIT OR Apache-2.0 | 3 |
| [crossbeam-utils](https://crates.io/crates/crossbeam-utils/0.8.23) | 0.8.23 | MIT OR Apache-2.0 | 2 |
| [crossterm](https://crates.io/crates/crossterm/0.29.0) | 0.29.0 | MIT | 1 |
| [crossterm_winapi](https://crates.io/crates/crossterm_winapi/0.9.1) | 0.9.1 | MIT | 1 |
| [crypto-common](https://crates.io/crates/crypto-common/0.1.7) | 0.1.7 | MIT OR Apache-2.0 | 2 |
| [crypto-common](https://crates.io/crates/crypto-common/0.2.2) | 0.2.2 | MIT OR Apache-2.0 | 2 |
| [cssparser](https://crates.io/crates/cssparser/0.38.0) | 0.38.0 | MPL-2.0 | 1 |
| [cssparser-macros](https://crates.io/crates/cssparser-macros/0.7.1) | 0.7.1 | MPL-2.0 | 1 |
| [ctor](https://crates.io/crates/ctor/1.0.15) | 1.0.15 | Apache-2.0 OR MIT | 2 |
| [darling](https://crates.io/crates/darling/0.24.1) | 0.24.1 | MIT | 1 |
| [darling_core](https://crates.io/crates/darling_core/0.24.1) | 0.24.1 | MIT | 1 |
| [darling_macro](https://crates.io/crates/darling_macro/0.24.1) | 0.24.1 | MIT | 1 |
| [dbus](https://crates.io/crates/dbus/0.9.12) | 0.9.12 | Apache-2.0/MIT | 2 |
| [dbus-secret-service](https://crates.io/crates/dbus-secret-service/4.2.1) | 4.2.1 | MIT OR Apache-2.0 | 2 |
| [deranged](https://crates.io/crates/deranged/0.5.9) | 0.5.9 | MIT OR Apache-2.0 | 2 |
| [derive_more](https://crates.io/crates/derive_more/2.1.1) | 2.1.1 | MIT | 1 |
| [derive_more-impl](https://crates.io/crates/derive_more-impl/2.1.1) | 2.1.1 | MIT | 1 |
| [digest](https://crates.io/crates/digest/0.10.7) | 0.10.7 | MIT OR Apache-2.0 | 2 |
| [digest](https://crates.io/crates/digest/0.11.3) | 0.11.3 | MIT OR Apache-2.0 | 2 |
| [dirs](https://crates.io/crates/dirs/7.0.0) | 7.0.0 | MIT OR Apache-2.0 | 2 |
| [dirs-sys](https://crates.io/crates/dirs-sys/0.5.0) | 0.5.0 | MIT OR Apache-2.0 | 2 |
| [dispatch2](https://crates.io/crates/dispatch2/0.3.1) | 0.3.1 | Zlib OR Apache-2.0 OR MIT | 2 |
| [displaydoc](https://crates.io/crates/displaydoc/0.2.7) | 0.2.7 | MIT OR Apache-2.0 | 2 |
| [dlib](https://crates.io/crates/dlib/0.5.3) | 0.5.3 | MIT | 1 |
| [dlopen2](https://crates.io/crates/dlopen2/0.8.2) | 0.8.2 | MIT | 1 |
| [dlopen2_derive](https://crates.io/crates/dlopen2_derive/0.4.3) | 0.4.3 | MIT | 1 |
| [document-features](https://crates.io/crates/document-features/0.2.12) | 0.2.12 | MIT OR Apache-2.0 | 2 |
| [dom_query](https://crates.io/crates/dom_query/0.30.1) | 0.30.1 | MIT | 1 |
| [downcast-rs](https://crates.io/crates/downcast-rs/1.2.1) | 1.2.1 | MIT/Apache-2.0 | 2 |
| [dpi](https://crates.io/crates/dpi/0.1.2) | 0.1.2 | Apache-2.0 AND MIT | 2 |
| [dtoa](https://crates.io/crates/dtoa/1.0.11) | 1.0.11 | MIT OR Apache-2.0 | 2 |
| [dtoa-short](https://crates.io/crates/dtoa-short/0.3.5) | 0.3.5 | MPL-2.0 | 1 |
| [dunce](https://crates.io/crates/dunce/1.0.5) | 1.0.5 | CC0-1.0 OR MIT-0 OR Apache-2.0 | 1 |
| [dyn-clone](https://crates.io/crates/dyn-clone/1.0.20) | 1.0.20 | MIT OR Apache-2.0 | 2 |
| [either](https://crates.io/crates/either/1.19.0) | 1.19.0 | MIT OR Apache-2.0 | 2 |
| [embed-resource](https://crates.io/crates/embed-resource/3.0.12) | 3.0.12 | MIT | 1 |
| [embed_plist](https://crates.io/crates/embed_plist/1.2.2) | 1.2.2 | MIT OR Apache-2.0 | 2 |
| [endi](https://crates.io/crates/endi/1.1.1) | 1.1.1 | MIT | 1 |
| [enumflags2](https://crates.io/crates/enumflags2/0.7.12) | 0.7.12 | MIT OR Apache-2.0 | 2 |
| [enumflags2_derive](https://crates.io/crates/enumflags2_derive/0.7.12) | 0.7.12 | MIT OR Apache-2.0 | 2 |
| [equivalent](https://crates.io/crates/equivalent/1.0.3) | 1.0.3 | Apache-2.0 OR MIT | 2 |
| [erased-serde](https://crates.io/crates/erased-serde/0.4.12) | 0.4.12 | MIT OR Apache-2.0 | 2 |
| [errno](https://crates.io/crates/errno/0.3.15) | 0.3.15 | MIT OR Apache-2.0 | 2 |
| [event-listener](https://crates.io/crates/event-listener/5.4.2) | 5.4.2 | Apache-2.0 OR MIT | 2 |
| [event-listener-strategy](https://crates.io/crates/event-listener-strategy/0.5.4) | 0.5.4 | Apache-2.0 OR MIT | 2 |
| [fallible-iterator](https://crates.io/crates/fallible-iterator/0.3.0) | 0.3.0 | MIT/Apache-2.0 | 2 |
| [fallible-streaming-iterator](https://crates.io/crates/fallible-streaming-iterator/0.1.9) | 0.1.9 | MIT/Apache-2.0 | 2 |
| [fastrand](https://crates.io/crates/fastrand/2.5.0) | 2.5.0 | Apache-2.0 OR MIT | 2 |
| [fdeflate](https://crates.io/crates/fdeflate/0.3.7) | 0.3.7 | MIT OR Apache-2.0 | 2 |
| [field-offset](https://crates.io/crates/field-offset/0.3.7) | 0.3.7 | MIT OR Apache-2.0 | 2 |
| [find-msvc-tools](https://crates.io/crates/find-msvc-tools/0.1.18) | 0.1.18 | MIT OR Apache-2.0 | 2 |
| [flate2](https://crates.io/crates/flate2/1.1.11) | 1.1.11 | MIT OR Apache-2.0 | 2 |
| [fnv](https://crates.io/crates/fnv/1.0.7) | 1.0.7 | Apache-2.0 / MIT | 2 |
| [foldhash](https://crates.io/crates/foldhash/0.2.0) | 0.2.0 | Zlib | 1 |
| [foreign-types](https://crates.io/crates/foreign-types/0.3.2) | 0.3.2 | MIT/Apache-2.0 | 2 |
| [foreign-types](https://crates.io/crates/foreign-types/0.5.0) | 0.5.0 | MIT/Apache-2.0 | 2 |
| [foreign-types-macros](https://crates.io/crates/foreign-types-macros/0.2.4) | 0.2.4 | MIT/Apache-2.0 | 2 |
| [foreign-types-shared](https://crates.io/crates/foreign-types-shared/0.1.1) | 0.1.1 | MIT/Apache-2.0 | 2 |
| [foreign-types-shared](https://crates.io/crates/foreign-types-shared/0.3.1) | 0.3.1 | MIT/Apache-2.0 | 2 |
| [form_urlencoded](https://crates.io/crates/form_urlencoded/1.2.3) | 1.2.3 | MIT OR Apache-2.0 | 2 |
| [futures-channel](https://crates.io/crates/futures-channel/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [futures-core](https://crates.io/crates/futures-core/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [futures-executor](https://crates.io/crates/futures-executor/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [futures-io](https://crates.io/crates/futures-io/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [futures-lite](https://crates.io/crates/futures-lite/2.7.0) | 2.7.0 | Apache-2.0 OR MIT | 3 |
| [futures-macro](https://crates.io/crates/futures-macro/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [futures-sink](https://crates.io/crates/futures-sink/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [futures-task](https://crates.io/crates/futures-task/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [futures-util](https://crates.io/crates/futures-util/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [gdk](https://crates.io/crates/gdk/0.19.0) | 0.19.0 | MIT | 2 |
| [gdk-pixbuf](https://crates.io/crates/gdk-pixbuf/0.22.11) | 0.22.11 | MIT | 2 |
| [gdk-pixbuf-sys](https://crates.io/crates/gdk-pixbuf-sys/0.22.9) | 0.22.9 | MIT | 1 |
| [gdk-sys](https://crates.io/crates/gdk-sys/0.19.0) | 0.19.0 | MIT | 1 |
| [gdkwayland-sys](https://crates.io/crates/gdkwayland-sys/0.19.0) | 0.19.0 | MIT | 1 |
| [gdkx11](https://crates.io/crates/gdkx11/0.19.0) | 0.19.0 | MIT | 2 |
| [gdkx11-sys](https://crates.io/crates/gdkx11-sys/0.19.0) | 0.19.0 | MIT | 1 |
| [generic-array](https://crates.io/crates/generic-array/0.14.7) | 0.14.7 | MIT | 1 |
| [getrandom](https://crates.io/crates/getrandom/0.2.17) | 0.2.17 | MIT OR Apache-2.0 | 2 |
| [getrandom](https://crates.io/crates/getrandom/0.3.4) | 0.3.4 | MIT OR Apache-2.0 | 2 |
| [getrandom](https://crates.io/crates/getrandom/0.4.4) | 0.4.4 | MIT OR Apache-2.0 | 2 |
| [gio](https://crates.io/crates/gio/0.22.11) | 0.22.11 | MIT | 2 |
| [gio-sys](https://crates.io/crates/gio-sys/0.22.11) | 0.22.11 | MIT | 1 |
| [glib](https://crates.io/crates/glib/0.22.11) | 0.22.11 | MIT | 2 |
| [glib-macros](https://crates.io/crates/glib-macros/0.22.11) | 0.22.11 | MIT | 2 |
| [glib-sys](https://crates.io/crates/glib-sys/0.22.11) | 0.22.11 | MIT | 1 |
| [glob](https://crates.io/crates/glob/0.3.4) | 0.3.4 | MIT OR Apache-2.0 | 2 |
| [gobject-sys](https://crates.io/crates/gobject-sys/0.22.9) | 0.22.9 | MIT | 1 |
| [gtk](https://crates.io/crates/gtk/0.19.0) | 0.19.0 | MIT | 2 |
| [gtk-sys](https://crates.io/crates/gtk-sys/0.19.0) | 0.19.0 | MIT | 1 |
| [gtk3-macros](https://crates.io/crates/gtk3-macros/0.19.0) | 0.19.0 | MIT | 2 |
| [hashbrown](https://crates.io/crates/hashbrown/0.16.1) | 0.16.1 | MIT OR Apache-2.0 | 2 |
| [hashbrown](https://crates.io/crates/hashbrown/0.17.2) | 0.17.2 | MIT OR Apache-2.0 | 2 |
| [hashlink](https://crates.io/crates/hashlink/0.12.3) | 0.12.3 | MIT OR Apache-2.0 | 2 |
| [heck](https://crates.io/crates/heck/0.5.0) | 0.5.0 | MIT OR Apache-2.0 | 2 |
| [hermit-abi](https://crates.io/crates/hermit-abi/0.5.3) | 0.5.3 | MIT OR Apache-2.0 | 2 |
| [hex](https://crates.io/crates/hex/0.4.3) | 0.4.3 | MIT OR Apache-2.0 | 2 |
| [hkdf](https://crates.io/crates/hkdf/0.12.4) | 0.12.4 | MIT OR Apache-2.0 | 2 |
| [hmac](https://crates.io/crates/hmac/0.12.1) | 0.12.1 | MIT OR Apache-2.0 | 2 |
| [html5ever](https://crates.io/crates/html5ever/0.40.1) | 0.40.1 | MIT OR Apache-2.0 | 2 |
| [http](https://crates.io/crates/http/1.6.0) | 1.6.0 | MIT OR Apache-2.0 | 2 |
| [http-body](https://crates.io/crates/http-body/1.1.0) | 1.1.0 | MIT | 1 |
| [http-body-util](https://crates.io/crates/http-body-util/0.1.5) | 0.1.5 | MIT | 1 |
| [httparse](https://crates.io/crates/httparse/1.10.1) | 1.10.1 | MIT OR Apache-2.0 | 2 |
| [hybrid-array](https://crates.io/crates/hybrid-array/0.4.16) | 0.4.16 | MIT OR Apache-2.0 | 2 |
| [hyper](https://crates.io/crates/hyper/1.13.1) | 1.13.1 | MIT | 1 |
| [hyper-tls](https://crates.io/crates/hyper-tls/0.6.0) | 0.6.0 | MIT/Apache-2.0 | 2 |
| [hyper-util](https://crates.io/crates/hyper-util/0.1.22) | 0.1.22 | MIT | 1 |
| [iana-time-zone](https://crates.io/crates/iana-time-zone/0.1.65) | 0.1.65 | MIT OR Apache-2.0 | 2 |
| [iana-time-zone-haiku](https://crates.io/crates/iana-time-zone-haiku/0.1.2) | 0.1.2 | MIT OR Apache-2.0 | 2 |
| [ico](https://crates.io/crates/ico/0.6.0) | 0.6.0 | MIT | 1 |
| [icu_collections](https://crates.io/crates/icu_collections/2.4.0) | 2.4.0 | Unicode-3.0 | 1 |
| [icu_locale_core](https://crates.io/crates/icu_locale_core/2.4.0) | 2.4.0 | Unicode-3.0 | 1 |
| [icu_normalizer](https://crates.io/crates/icu_normalizer/2.4.0) | 2.4.0 | Unicode-3.0 | 1 |
| [icu_normalizer_data](https://crates.io/crates/icu_normalizer_data/2.4.0) | 2.4.0 | Unicode-3.0 | 1 |
| [icu_properties](https://crates.io/crates/icu_properties/2.4.0) | 2.4.0 | Unicode-3.0 | 1 |
| [icu_properties_data](https://crates.io/crates/icu_properties_data/2.4.0) | 2.4.0 | Unicode-3.0 | 1 |
| [icu_provider](https://crates.io/crates/icu_provider/2.4.0) | 2.4.0 | Unicode-3.0 | 1 |
| [ident_case](https://crates.io/crates/ident_case/1.0.1) | 1.0.1 | MIT/Apache-2.0 | 1 |
| [idna](https://crates.io/crates/idna/1.1.0) | 1.1.0 | MIT OR Apache-2.0 | 2 |
| [idna_adapter](https://crates.io/crates/idna_adapter/1.2.2) | 1.2.2 | Apache-2.0 OR MIT | 2 |
| [indexmap](https://crates.io/crates/indexmap/2.15.0) | 2.15.0 | Apache-2.0 OR MIT | 2 |
| [indoc](https://crates.io/crates/indoc/2.0.9) | 2.0.9 | MIT OR Apache-2.0 | 2 |
| [infer](https://crates.io/crates/infer/0.22.0) | 0.22.0 | MIT | 1 |
| [inout](https://crates.io/crates/inout/0.1.4) | 0.1.4 | MIT OR Apache-2.0 | 2 |
| [instability](https://crates.io/crates/instability/0.3.14) | 0.3.14 | MIT | 1 |
| [ipnet](https://crates.io/crates/ipnet/2.12.3) | 2.12.3 | MIT OR Apache-2.0 | 2 |
| [itertools](https://crates.io/crates/itertools/0.14.0) | 0.14.0 | MIT OR Apache-2.0 | 2 |
| [itoa](https://crates.io/crates/itoa/1.0.19) | 1.0.19 | MIT OR Apache-2.0 | 2 |
| [javascriptcore-rs](https://crates.io/crates/javascriptcore-rs/2.1.0) | 2.1.0 | MIT | 1 |
| [javascriptcore-rs-sys](https://crates.io/crates/javascriptcore-rs-sys/2.1.0) | 2.1.0 | MIT | 1 |
| [jni](https://crates.io/crates/jni/0.21.1) | 0.21.1 | MIT/Apache-2.0 | 2 |
| [jni](https://crates.io/crates/jni/0.22.5) | 0.22.5 | MIT OR Apache-2.0 | 1 |
| [jni-macros](https://crates.io/crates/jni-macros/0.22.5) | 0.22.5 | MIT OR Apache-2.0 | 1 |
| [jni-sys](https://crates.io/crates/jni-sys/0.3.1) | 0.3.1 | MIT OR Apache-2.0 | 2 |
| [jni-sys](https://crates.io/crates/jni-sys/0.4.1) | 0.4.1 | MIT OR Apache-2.0 | 2 |
| [jni-sys-macros](https://crates.io/crates/jni-sys-macros/0.4.1) | 0.4.1 | MIT OR Apache-2.0 | 1 |
| [js-sys](https://crates.io/crates/js-sys/0.3.107) | 0.3.107 | MIT OR Apache-2.0 | 2 |
| [json-patch](https://crates.io/crates/json-patch/5.0.0) | 5.0.0 | MIT/Apache-2.0 | 2 |
| [jsonptr](https://crates.io/crates/jsonptr/0.8.2) | 0.8.2 | MIT OR Apache-2.0 | 2 |
| [kasuari](https://crates.io/crates/kasuari/0.4.13) | 0.4.13 | MIT OR Apache-2.0 | 2 |
| [keyboard-types](https://crates.io/crates/keyboard-types/0.8.3) | 0.8.3 | MIT OR Apache-2.0 | 2 |
| [keyring](https://crates.io/crates/keyring/3.6.3) | 3.6.3 | MIT OR Apache-2.0 | 2 |
| [libappindicator](https://crates.io/crates/libappindicator/0.10.0) | 0.10.0 | Apache-2.0 OR MIT | 2 |
| [libappindicator-sys](https://crates.io/crates/libappindicator-sys/0.10.0) | 0.10.0 | Apache-2.0 OR MIT | 1 |
| [libc](https://crates.io/crates/libc/0.2.192) | 0.2.192 | MIT OR Apache-2.0 | 2 |
| [libdbus-sys](https://crates.io/crates/libdbus-sys/0.2.7) | 0.2.7 | Apache-2.0/MIT | 4 |
| [libloading](https://crates.io/crates/libloading/0.8.9) | 0.8.9 | ISC | 1 |
| [libloading](https://crates.io/crates/libloading/0.9.1) | 0.9.1 | ISC | 1 |
| [libm](https://crates.io/crates/libm/0.2.16) | 0.2.16 | MIT | 1 |
| [libredox](https://crates.io/crates/libredox/0.1.25) | 0.1.25 | MIT | 1 |
| [libsqlite3-sys](https://crates.io/crates/libsqlite3-sys/0.39.1) | 0.39.1 | MIT | 1 |
| [line-clipping](https://crates.io/crates/line-clipping/0.3.8) | 0.3.8 | MIT OR Apache-2.0 | 2 |
| [link-section](https://crates.io/crates/link-section/0.19.5) | 0.19.5 | Apache-2.0 OR MIT | 2 |
| [linux-raw-sys](https://crates.io/crates/linux-raw-sys/0.12.1) | 0.12.1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | 4 |
| [litemap](https://crates.io/crates/litemap/0.8.3) | 0.8.3 | Unicode-3.0 | 1 |
| [litrs](https://crates.io/crates/litrs/1.1.0) | 1.1.0 | MIT OR Apache-2.0 | 2 |
| [lock_api](https://crates.io/crates/lock_api/0.4.14) | 0.4.14 | MIT OR Apache-2.0 | 2 |
| [log](https://crates.io/crates/log/0.4.35) | 0.4.35 | MIT OR Apache-2.0 | 2 |
| [lru](https://crates.io/crates/lru/0.18.5) | 0.18.5 | MIT | 1 |
| [markup5ever](https://crates.io/crates/markup5ever/0.40.0) | 0.40.0 | MIT OR Apache-2.0 | 2 |
| [memchr](https://crates.io/crates/memchr/2.8.4) | 2.8.4 | Unlicense OR MIT | 3 |
| [memoffset](https://crates.io/crates/memoffset/0.9.1) | 0.9.1 | MIT | 1 |
| [mime](https://crates.io/crates/mime/0.3.18) | 0.3.18 | MIT OR Apache-2.0 | 2 |
| [miniz_oxide](https://crates.io/crates/miniz_oxide/0.8.9) | 0.8.9 | MIT OR Zlib OR Apache-2.0 | 4 |
| [miniz_oxide](https://crates.io/crates/miniz_oxide/0.9.1) | 0.9.1 | MIT OR Zlib OR Apache-2.0 | 4 |
| [mio](https://crates.io/crates/mio/1.2.6) | 1.2.6 | MIT | 1 |
| [muda](https://crates.io/crates/muda/0.22.3) | 0.22.3 | Apache-2.0 OR MIT | 3 |
| [native-tls](https://crates.io/crates/native-tls/0.2.18) | 0.2.18 | MIT OR Apache-2.0 | 2 |
| [ndk](https://crates.io/crates/ndk/0.9.0) | 0.9.0 | MIT OR Apache-2.0 | 1 |
| [ndk-context](https://crates.io/crates/ndk-context/0.1.1) | 0.1.1 | MIT OR Apache-2.0 | 1 |
| [ndk-sys](https://crates.io/crates/ndk-sys/0.6.0+11769913) | 0.6.0+11769913 | MIT OR Apache-2.0 | 1 |
| [new_debug_unreachable](https://crates.io/crates/new_debug_unreachable/1.0.6) | 1.0.6 | MIT | 1 |
| [nix](https://crates.io/crates/nix/0.29.0) | 0.29.0 | MIT | 1 |
| [num](https://crates.io/crates/num/0.4.3) | 0.4.3 | MIT OR Apache-2.0 | 2 |
| [num-bigint](https://crates.io/crates/num-bigint/0.4.8) | 0.4.8 | MIT OR Apache-2.0 | 2 |
| [num-complex](https://crates.io/crates/num-complex/0.4.6) | 0.4.6 | MIT OR Apache-2.0 | 2 |
| [num-conv](https://crates.io/crates/num-conv/0.2.2) | 0.2.2 | MIT OR Apache-2.0 | 2 |
| [num-integer](https://crates.io/crates/num-integer/0.1.47) | 0.1.47 | MIT OR Apache-2.0 | 2 |
| [num-iter](https://crates.io/crates/num-iter/0.1.46) | 0.1.46 | MIT OR Apache-2.0 | 2 |
| [num-rational](https://crates.io/crates/num-rational/0.4.2) | 0.4.2 | MIT OR Apache-2.0 | 2 |
| [num-traits](https://crates.io/crates/num-traits/0.2.19) | 0.2.19 | MIT OR Apache-2.0 | 2 |
| [num_enum](https://crates.io/crates/num_enum/0.7.6) | 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | 3 |
| [num_enum_derive](https://crates.io/crates/num_enum_derive/0.7.6) | 0.7.6 | BSD-3-Clause OR MIT OR Apache-2.0 | 3 |
| [num_threads](https://crates.io/crates/num_threads/0.1.8) | 0.1.8 | MIT OR Apache-2.0 | 2 |
| [objc2](https://crates.io/crates/objc2/0.6.5) | 0.6.5 | MIT | 2 |
| [objc2-app-kit](https://crates.io/crates/objc2-app-kit/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-cloud-kit](https://crates.io/crates/objc2-cloud-kit/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-core-data](https://crates.io/crates/objc2-core-data/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-core-foundation](https://crates.io/crates/objc2-core-foundation/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-core-graphics](https://crates.io/crates/objc2-core-graphics/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-core-image](https://crates.io/crates/objc2-core-image/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-core-location](https://crates.io/crates/objc2-core-location/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-core-text](https://crates.io/crates/objc2-core-text/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-encode](https://crates.io/crates/objc2-encode/4.1.0) | 4.1.0 | MIT | 2 |
| [objc2-exception-helper](https://crates.io/crates/objc2-exception-helper/0.1.1) | 0.1.1 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-foundation](https://crates.io/crates/objc2-foundation/0.3.2) | 0.3.2 | MIT | 2 |
| [objc2-io-surface](https://crates.io/crates/objc2-io-surface/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-quartz-core](https://crates.io/crates/objc2-quartz-core/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-ui-kit](https://crates.io/crates/objc2-ui-kit/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-user-notifications](https://crates.io/crates/objc2-user-notifications/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [objc2-web-kit](https://crates.io/crates/objc2-web-kit/0.3.2) | 0.3.2 | Zlib OR Apache-2.0 OR MIT | 2 |
| [once_cell](https://crates.io/crates/once_cell/1.21.4) | 1.21.4 | MIT OR Apache-2.0 | 2 |
| [openssl](https://crates.io/crates/openssl/0.10.83) | 0.10.83 | Apache-2.0 | 2 |
| [openssl-macros](https://crates.io/crates/openssl-macros/0.1.2) | 0.1.2 | MIT OR Apache-2.0 | 2 |
| [openssl-probe](https://crates.io/crates/openssl-probe/0.2.1) | 0.2.1 | MIT OR Apache-2.0 | 2 |
| [openssl-sys](https://crates.io/crates/openssl-sys/0.9.119) | 0.9.119 | MIT | 1 |
| [option-ext](https://crates.io/crates/option-ext/0.2.0) | 0.2.0 | MPL-2.0 | 1 |
| [ordered-stream](https://crates.io/crates/ordered-stream/0.2.1) | 0.2.1 | MIT OR Apache-2.0 | 2 |
| [palette](https://crates.io/crates/palette/0.7.7) | 0.7.7 | MIT OR Apache-2.0 | 2 |
| [palette_derive](https://crates.io/crates/palette_derive/0.7.7) | 0.7.7 | MIT OR Apache-2.0 | 2 |
| [palette_math](https://crates.io/crates/palette_math/0.7.7) | 0.7.7 | MIT OR Apache-2.0 | 2 |
| [pango](https://crates.io/crates/pango/0.22.9) | 0.22.9 | MIT | 2 |
| [pango-sys](https://crates.io/crates/pango-sys/0.22.11) | 0.22.11 | MIT | 1 |
| [parking](https://crates.io/crates/parking/2.2.1) | 2.2.1 | Apache-2.0 OR MIT | 3 |
| [parking_lot](https://crates.io/crates/parking_lot/0.12.5) | 0.12.5 | MIT OR Apache-2.0 | 2 |
| [parking_lot_core](https://crates.io/crates/parking_lot_core/0.9.12) | 0.9.12 | MIT OR Apache-2.0 | 2 |
| [percent-encoding](https://crates.io/crates/percent-encoding/2.3.2) | 2.3.2 | MIT OR Apache-2.0 | 2 |
| [phf](https://crates.io/crates/phf/0.14.0) | 0.14.0 | MIT | 1 |
| [phf_codegen](https://crates.io/crates/phf_codegen/0.14.0) | 0.14.0 | MIT | 1 |
| [phf_generator](https://crates.io/crates/phf_generator/0.14.0) | 0.14.0 | MIT | 1 |
| [phf_macros](https://crates.io/crates/phf_macros/0.14.0) | 0.14.0 | MIT | 1 |
| [phf_shared](https://crates.io/crates/phf_shared/0.14.0) | 0.14.0 | MIT | 1 |
| [pin-project-lite](https://crates.io/crates/pin-project-lite/0.2.19) | 0.2.19 | Apache-2.0 OR MIT | 2 |
| [piper](https://crates.io/crates/piper/0.2.5) | 0.2.5 | MIT OR Apache-2.0 | 2 |
| [pkg-config](https://crates.io/crates/pkg-config/0.3.34) | 0.3.34 | MIT OR Apache-2.0 | 2 |
| [plist](https://crates.io/crates/plist/1.11.0) | 1.11.0 | MIT | 1 |
| [png](https://crates.io/crates/png/0.18.1) | 0.18.1 | MIT OR Apache-2.0 | 2 |
| [polling](https://crates.io/crates/polling/3.12.0) | 3.12.0 | Apache-2.0 OR MIT | 2 |
| [pollster](https://crates.io/crates/pollster/0.4.0) | 0.4.0 | Apache-2.0/MIT | 2 |
| [portable-atomic](https://crates.io/crates/portable-atomic/1.15.0) | 1.15.0 | Apache-2.0 OR MIT | 2 |
| [potential_utf](https://crates.io/crates/potential_utf/0.1.6) | 0.1.6 | Unicode-3.0 | 1 |
| [powerfmt](https://crates.io/crates/powerfmt/0.2.1) | 0.2.1 | MIT OR Apache-2.0 | 2 |
| [ppv-lite86](https://crates.io/crates/ppv-lite86/0.2.21) | 0.2.21 | MIT OR Apache-2.0 | 2 |
| [precomputed-hash](https://crates.io/crates/precomputed-hash/0.1.1) | 0.1.1 | MIT | 1 |
| [proc-macro-crate](https://crates.io/crates/proc-macro-crate/3.5.0) | 3.5.0 | MIT OR Apache-2.0 | 2 |
| [proc-macro2](https://crates.io/crates/proc-macro2/1.0.107) | 1.0.107 | MIT OR Apache-2.0 | 2 |
| [quick-xml](https://crates.io/crates/quick-xml/0.41.0) | 0.41.0 | MIT | 1 |
| [quick-xml](https://crates.io/crates/quick-xml/0.42.0) | 0.42.0 | MIT | 1 |
| [quote](https://crates.io/crates/quote/1.0.47) | 1.0.47 | MIT OR Apache-2.0 | 2 |
| [r-efi](https://crates.io/crates/r-efi/5.3.0) | 5.3.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | 1 |
| [r-efi](https://crates.io/crates/r-efi/7.2.0) | 7.2.0 | MIT OR Apache-2.0 OR LGPL-2.1-or-later | 1 |
| [rand](https://crates.io/crates/rand/0.8.8) | 0.8.8 | MIT OR Apache-2.0 | 3 |
| [rand](https://crates.io/crates/rand/0.9.5) | 0.9.5 | MIT OR Apache-2.0 | 3 |
| [rand_chacha](https://crates.io/crates/rand_chacha/0.3.1) | 0.3.1 | MIT OR Apache-2.0 | 3 |
| [rand_chacha](https://crates.io/crates/rand_chacha/0.9.0) | 0.9.0 | MIT OR Apache-2.0 | 3 |
| [rand_core](https://crates.io/crates/rand_core/0.6.4) | 0.6.4 | MIT OR Apache-2.0 | 3 |
| [rand_core](https://crates.io/crates/rand_core/0.9.5) | 0.9.5 | MIT OR Apache-2.0 | 3 |
| [ratatui](https://crates.io/crates/ratatui/0.30.2) | 0.30.2 | MIT | 1 |
| [ratatui-core](https://crates.io/crates/ratatui-core/0.1.2) | 0.1.2 | MIT | 1 |
| [ratatui-crossterm](https://crates.io/crates/ratatui-crossterm/0.1.2) | 0.1.2 | MIT | 1 |
| [ratatui-widgets](https://crates.io/crates/ratatui-widgets/0.3.2) | 0.3.2 | MIT | 1 |
| [raw-window-handle](https://crates.io/crates/raw-window-handle/0.6.2) | 0.6.2 | MIT OR Apache-2.0 OR Zlib | 3 |
| [redox_syscall](https://crates.io/crates/redox_syscall/0.5.18) | 0.5.18 | MIT | 1 |
| [redox_users](https://crates.io/crates/redox_users/0.5.3) | 0.5.3 | MIT | 1 |
| [regex](https://crates.io/crates/regex/1.13.2) | 1.13.2 | MIT OR Apache-2.0 | 2 |
| [regex-automata](https://crates.io/crates/regex-automata/0.4.19) | 0.4.19 | MIT OR Apache-2.0 | 2 |
| [regex-syntax](https://crates.io/crates/regex-syntax/0.8.12) | 0.8.12 | MIT OR Apache-2.0 | 3 |
| [reqwest](https://crates.io/crates/reqwest/0.13.5) | 0.13.5 | MIT OR Apache-2.0 | 2 |
| [rfd](https://crates.io/crates/rfd/0.15.4) | 0.15.4 | MIT | 1 |
| [rsqlite-vfs](https://crates.io/crates/rsqlite-vfs/0.1.1) | 0.1.1 | MIT | 1 |
| [rusqlite](https://crates.io/crates/rusqlite/0.41.1) | 0.41.1 | MIT | 1 |
| [rustc-hash](https://crates.io/crates/rustc-hash/2.1.5) | 2.1.5 | Apache-2.0 OR MIT | 2 |
| [rustc_version](https://crates.io/crates/rustc_version/0.4.1) | 0.4.1 | MIT OR Apache-2.0 | 2 |
| [rustix](https://crates.io/crates/rustix/1.1.7) | 1.1.7 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | 4 |
| [rustls-pki-types](https://crates.io/crates/rustls-pki-types/1.15.1) | 1.15.1 | MIT OR Apache-2.0 | 2 |
| [rustversion](https://crates.io/crates/rustversion/1.0.23) | 1.0.23 | MIT OR Apache-2.0 | 2 |
| [ryu](https://crates.io/crates/ryu/1.0.23) | 1.0.23 | Apache-2.0 OR BSL-1.0 | 2 |
| [same-file](https://crates.io/crates/same-file/1.0.6) | 1.0.6 | Unlicense/MIT | 3 |
| [schannel](https://crates.io/crates/schannel/0.1.29) | 0.1.29 | MIT | 1 |
| [schemars](https://crates.io/crates/schemars/0.8.22) | 0.8.22 | MIT | 1 |
| [schemars_derive](https://crates.io/crates/schemars_derive/0.8.22) | 0.8.22 | MIT | 1 |
| [scoped-tls](https://crates.io/crates/scoped-tls/1.0.1) | 1.0.1 | MIT/Apache-2.0 | 2 |
| [scopeguard](https://crates.io/crates/scopeguard/1.2.0) | 1.2.0 | MIT OR Apache-2.0 | 2 |
| [secret-service](https://crates.io/crates/secret-service/4.0.0) | 4.0.0 | MIT OR Apache-2.0 | 2 |
| [security-framework](https://crates.io/crates/security-framework/3.7.0) | 3.7.0 | MIT OR Apache-2.0 | 2 |
| [security-framework-sys](https://crates.io/crates/security-framework-sys/2.17.0) | 2.17.0 | MIT OR Apache-2.0 | 2 |
| [selectors](https://crates.io/crates/selectors/0.41.0) | 0.41.0 | MPL-2.0 | 1 |
| [semver](https://crates.io/crates/semver/1.0.28) | 1.0.28 | MIT OR Apache-2.0 | 2 |
| [serde](https://crates.io/crates/serde/1.0.230) | 1.0.230 | MIT OR Apache-2.0 | 2 |
| [serde-untagged](https://crates.io/crates/serde-untagged/0.1.9) | 0.1.9 | MIT OR Apache-2.0 | 2 |
| [serde_core](https://crates.io/crates/serde_core/1.0.230) | 1.0.230 | MIT OR Apache-2.0 | 2 |
| [serde_derive](https://crates.io/crates/serde_derive/1.0.230) | 1.0.230 | MIT OR Apache-2.0 | 2 |
| [serde_derive_internals](https://crates.io/crates/serde_derive_internals/0.29.1) | 0.29.1 | MIT OR Apache-2.0 | 2 |
| [serde_json](https://crates.io/crates/serde_json/1.0.157) | 1.0.157 | MIT OR Apache-2.0 | 2 |
| [serde_repr](https://crates.io/crates/serde_repr/0.1.21) | 0.1.21 | MIT OR Apache-2.0 | 2 |
| [serde_spanned](https://crates.io/crates/serde_spanned/1.1.3) | 1.1.3 | MIT OR Apache-2.0 | 2 |
| [serde_urlencoded](https://crates.io/crates/serde_urlencoded/0.7.1) | 0.7.1 | MIT/Apache-2.0 | 2 |
| [serde_with](https://crates.io/crates/serde_with/3.25.0) | 3.25.0 | MIT OR Apache-2.0 | 2 |
| [serde_with_macros](https://crates.io/crates/serde_with_macros/3.25.0) | 3.25.0 | MIT OR Apache-2.0 | 2 |
| [serialize-to-javascript](https://crates.io/crates/serialize-to-javascript/0.1.2) | 0.1.2 | MIT OR Apache-2.0 | 2 |
| [serialize-to-javascript-impl](https://crates.io/crates/serialize-to-javascript-impl/0.1.2) | 0.1.2 | MIT OR Apache-2.0 | 2 |
| [servo_arc](https://crates.io/crates/servo_arc/0.5.0) | 0.5.0 | MIT OR Apache-2.0 | 2 |
| [sha1](https://crates.io/crates/sha1/0.10.7) | 0.10.7 | MIT OR Apache-2.0 | 2 |
| [sha2](https://crates.io/crates/sha2/0.10.9) | 0.10.9 | MIT OR Apache-2.0 | 2 |
| [sha2](https://crates.io/crates/sha2/0.11.3) | 0.11.3 | MIT OR Apache-2.0 | 2 |
| [shlex](https://crates.io/crates/shlex/2.0.1) | 2.0.1 | MIT OR Apache-2.0 | 2 |
| [signal-hook](https://crates.io/crates/signal-hook/0.3.18) | 0.3.18 | Apache-2.0/MIT | 2 |
| [signal-hook-mio](https://crates.io/crates/signal-hook-mio/0.2.5) | 0.2.5 | MIT OR Apache-2.0 | 2 |
| [signal-hook-registry](https://crates.io/crates/signal-hook-registry/1.4.9) | 1.4.9 | MIT OR Apache-2.0 | 2 |
| [simd-adler32](https://crates.io/crates/simd-adler32/0.3.10) | 0.3.10 | MIT | 1 |
| [simd_cesu8](https://crates.io/crates/simd_cesu8/1.2.1) | 1.2.1 | Apache-2.0 OR MIT | 2 |
| [simdutf8](https://crates.io/crates/simdutf8/0.1.5) | 0.1.5 | MIT OR Apache-2.0 | 2 |
| [siphasher](https://crates.io/crates/siphasher/1.0.5) | 1.0.5 | MIT OR Apache-2.0 | 3 |
| [slab](https://crates.io/crates/slab/0.4.12) | 0.4.12 | MIT | 1 |
| [smallvec](https://crates.io/crates/smallvec/1.16.7) | 1.16.7 | MIT OR Apache-2.0 | 2 |
| [socket2](https://crates.io/crates/socket2/0.6.7) | 0.6.7 | MIT OR Apache-2.0 | 2 |
| [soup3](https://crates.io/crates/soup3/0.9.0) | 0.9.0 | MIT | 1 |
| [soup3-sys](https://crates.io/crates/soup3-sys/0.9.0) | 0.9.0 | MIT | 1 |
| [sqlite-wasm-rs](https://crates.io/crates/sqlite-wasm-rs/0.5.5) | 0.5.5 | MIT | 1 |
| [stable_deref_trait](https://crates.io/crates/stable_deref_trait/1.2.1) | 1.2.1 | MIT OR Apache-2.0 | 2 |
| [static_assertions](https://crates.io/crates/static_assertions/1.1.0) | 1.1.0 | MIT OR Apache-2.0 | 2 |
| [static_vcruntime](https://crates.io/crates/static_vcruntime/3.0.0) | 3.0.0 | MIT OR Apache-2.0 OR Zlib | 4 |
| [string_cache](https://crates.io/crates/string_cache/0.11.0) | 0.11.0 | MIT OR Apache-2.0 | 2 |
| [string_cache_codegen](https://crates.io/crates/string_cache_codegen/0.11.2) | 0.11.2 | MIT OR Apache-2.0 | 2 |
| [strsim](https://crates.io/crates/strsim/0.11.1) | 0.11.1 | MIT | 1 |
| [strum](https://crates.io/crates/strum/0.28.0) | 0.28.0 | MIT | 1 |
| [strum_macros](https://crates.io/crates/strum_macros/0.28.0) | 0.28.0 | MIT | 1 |
| [subtle](https://crates.io/crates/subtle/2.6.1) | 2.6.1 | BSD-3-Clause | 1 |
| [swift-rs](https://crates.io/crates/swift-rs/1.0.9) | 1.0.9 | MIT OR Apache-2.0 | 2 |
| [syn](https://crates.io/crates/syn/2.0.119) | 2.0.119 | MIT OR Apache-2.0 | 2 |
| [syn](https://crates.io/crates/syn/3.0.10) | 3.0.10 | MIT OR Apache-2.0 | 2 |
| [sync_wrapper](https://crates.io/crates/sync_wrapper/1.0.3) | 1.0.3 | Apache-2.0 | 1 |
| [synstructure](https://crates.io/crates/synstructure/0.14.0) | 0.14.0 | MIT | 1 |
| [system-deps](https://crates.io/crates/system-deps/7.0.8) | 7.0.8 | MIT OR Apache-2.0 | 2 |
| [system-deps](https://crates.io/crates/system-deps/9.0.1) | 9.0.1 | MIT OR Apache-2.0 | 2 |
| [tao](https://crates.io/crates/tao/0.38.0) | 0.38.0 | Apache-2.0 | 2 |
| [tao-macros](https://crates.io/crates/tao-macros/0.1.4) | 0.1.4 | MIT OR Apache-2.0 | 3 |
| [target-lexicon](https://crates.io/crates/target-lexicon/0.13.5) | 0.13.5 | Apache-2.0 WITH LLVM-exception | 1 |
| [tauri](https://crates.io/crates/tauri/2.13.1) | 2.13.1 | Apache-2.0 OR MIT | 2 |
| [tauri-build](https://crates.io/crates/tauri-build/2.8.1) | 2.8.1 | Apache-2.0 OR MIT | 2 |
| [tauri-codegen](https://crates.io/crates/tauri-codegen/2.8.1) | 2.8.1 | Apache-2.0 OR MIT | 2 |
| [tauri-macros](https://crates.io/crates/tauri-macros/2.8.1) | 2.8.1 | Apache-2.0 OR MIT | 2 |
| [tauri-runtime](https://crates.io/crates/tauri-runtime/2.13.1) | 2.13.1 | Apache-2.0 OR MIT | 2 |
| [tauri-runtime-wry](https://crates.io/crates/tauri-runtime-wry/2.14.0) | 2.14.0 | Apache-2.0 OR MIT | 2 |
| [tauri-utils](https://crates.io/crates/tauri-utils/2.11.1) | 2.11.1 | Apache-2.0 OR MIT | 2 |
| [tauri-winres](https://crates.io/crates/tauri-winres/0.3.7) | 0.3.7 | MIT | 1 |
| [tempfile](https://crates.io/crates/tempfile/3.27.0) | 3.27.0 | MIT OR Apache-2.0 | 2 |
| [tendril](https://crates.io/crates/tendril/0.5.1) | 0.5.1 | MIT OR Apache-2.0 | 2 |
| [thiserror](https://crates.io/crates/thiserror/1.0.69) | 1.0.69 | MIT OR Apache-2.0 | 2 |
| [thiserror](https://crates.io/crates/thiserror/2.0.24) | 2.0.24 | MIT OR Apache-2.0 | 2 |
| [thiserror-impl](https://crates.io/crates/thiserror-impl/1.0.69) | 1.0.69 | MIT OR Apache-2.0 | 2 |
| [thiserror-impl](https://crates.io/crates/thiserror-impl/2.0.24) | 2.0.24 | MIT OR Apache-2.0 | 2 |
| [time](https://crates.io/crates/time/0.3.55) | 0.3.55 | MIT OR Apache-2.0 | 2 |
| [time-core](https://crates.io/crates/time-core/0.1.9) | 0.1.9 | MIT OR Apache-2.0 | 2 |
| [time-macros](https://crates.io/crates/time-macros/0.2.32) | 0.2.32 | MIT OR Apache-2.0 | 2 |
| [tinystr](https://crates.io/crates/tinystr/0.8.5) | 0.8.5 | Unicode-3.0 | 1 |
| [tokio](https://crates.io/crates/tokio/1.55.0) | 1.55.0 | MIT | 1 |
| [tokio-native-tls](https://crates.io/crates/tokio-native-tls/0.3.1) | 0.3.1 | MIT | 1 |
| [tokio-util](https://crates.io/crates/tokio-util/0.7.20) | 0.7.20 | MIT | 1 |
| [toml](https://crates.io/crates/toml/1.2.3+spec-1.1.0) | 1.2.3+spec-1.1.0 | MIT OR Apache-2.0 | 2 |
| [toml_datetime](https://crates.io/crates/toml_datetime/1.1.3+spec-1.1.0) | 1.1.3+spec-1.1.0 | MIT OR Apache-2.0 | 2 |
| [toml_edit](https://crates.io/crates/toml_edit/0.25.22+spec-1.1.0) | 0.25.22+spec-1.1.0 | MIT OR Apache-2.0 | 2 |
| [toml_parser](https://crates.io/crates/toml_parser/1.1.7+spec-1.1.0) | 1.1.7+spec-1.1.0 | MIT OR Apache-2.0 | 2 |
| [toml_writer](https://crates.io/crates/toml_writer/1.2.0+spec-1.1.0) | 1.2.0+spec-1.1.0 | MIT OR Apache-2.0 | 2 |
| [tower](https://crates.io/crates/tower/0.5.3) | 0.5.3 | MIT | 1 |
| [tower-http](https://crates.io/crates/tower-http/0.6.11) | 0.6.11 | MIT | 1 |
| [tower-layer](https://crates.io/crates/tower-layer/0.3.3) | 0.3.3 | MIT | 1 |
| [tower-service](https://crates.io/crates/tower-service/0.3.3) | 0.3.3 | MIT | 1 |
| [tracing](https://crates.io/crates/tracing/0.1.45) | 0.1.45 | MIT | 1 |
| [tracing-attributes](https://crates.io/crates/tracing-attributes/0.1.32) | 0.1.32 | MIT | 1 |
| [tracing-core](https://crates.io/crates/tracing-core/0.1.37) | 0.1.37 | MIT | 2 |
| [tray-icon](https://crates.io/crates/tray-icon/0.27.0) | 0.27.0 | MIT OR Apache-2.0 | 3 |
| [try-lock](https://crates.io/crates/try-lock/0.2.5) | 0.2.5 | MIT | 1 |
| [typeid](https://crates.io/crates/typeid/1.0.3) | 1.0.3 | MIT OR Apache-2.0 | 2 |
| [typenum](https://crates.io/crates/typenum/1.20.1) | 1.20.1 | MIT OR Apache-2.0 | 3 |
| [uds_windows](https://crates.io/crates/uds_windows/1.2.1) | 1.2.1 | MIT | 1 |
| [unicode-ident](https://crates.io/crates/unicode-ident/1.0.27) | 1.0.27 | (MIT OR Apache-2.0) AND Unicode-3.0 | 3 |
| [unicode-segmentation](https://crates.io/crates/unicode-segmentation/1.14.0) | 1.14.0 | MIT OR Apache-2.0 | 3 |
| [unicode-truncate](https://crates.io/crates/unicode-truncate/2.0.1) | 2.0.1 | MIT OR Apache-2.0 | 3 |
| [unicode-width](https://crates.io/crates/unicode-width/0.2.0) | 0.2.0 | MIT OR Apache-2.0 | 3 |
| [url](https://crates.io/crates/url/2.5.9) | 2.5.9 | MIT OR Apache-2.0 | 2 |
| [urlencoding](https://crates.io/crates/urlencoding/2.1.3) | 2.1.3 | MIT | 1 |
| [urlpattern](https://crates.io/crates/urlpattern/0.6.0) | 0.6.0 | MIT | 1 |
| [utf8_iter](https://crates.io/crates/utf8_iter/1.1.0) | 1.1.0 | Apache-2.0 OR MIT | 3 |
| [utf_types](https://crates.io/crates/utf_types/1.0.0) | 1.0.0 | Apache-2.0 OR MIT | 3 |
| [uuid](https://crates.io/crates/uuid/1.30.0) | 1.30.0 | Apache-2.0 OR MIT | 2 |
| [vcpkg](https://crates.io/crates/vcpkg/0.2.15) | 0.2.15 | MIT/Apache-2.0 | 2 |
| [version-compare](https://crates.io/crates/version-compare/0.2.2) | 0.2.2 | MIT | 1 |
| [version_check](https://crates.io/crates/version_check/0.9.5) | 0.9.5 | MIT/Apache-2.0 | 2 |
| [vswhom](https://crates.io/crates/vswhom/0.1.0) | 0.1.0 | MIT | 1 |
| [vswhom-sys](https://crates.io/crates/vswhom-sys/0.1.3) | 0.1.3 | MIT | 1 |
| [walkdir](https://crates.io/crates/walkdir/2.5.1) | 2.5.1 | Unlicense/MIT | 3 |
| [want](https://crates.io/crates/want/0.3.2) | 0.3.2 | MIT | 1 |
| [wasi](https://crates.io/crates/wasi/0.11.1+wasi-snapshot-preview1) | 0.11.1+wasi-snapshot-preview1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | 3 |
| [wasip2](https://crates.io/crates/wasip2/1.0.4+wasi-0.2.12) | 1.0.4+wasi-0.2.12 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | 3 |
| [wasm-bindgen](https://crates.io/crates/wasm-bindgen/0.2.130) | 0.2.130 | MIT OR Apache-2.0 | 2 |
| [wasm-bindgen-futures](https://crates.io/crates/wasm-bindgen-futures/0.4.80) | 0.4.80 | MIT OR Apache-2.0 | 2 |
| [wasm-bindgen-macro](https://crates.io/crates/wasm-bindgen-macro/0.2.130) | 0.2.130 | MIT OR Apache-2.0 | 2 |
| [wasm-bindgen-macro-support](https://crates.io/crates/wasm-bindgen-macro-support/0.2.130) | 0.2.130 | MIT OR Apache-2.0 | 2 |
| [wasm-bindgen-shared](https://crates.io/crates/wasm-bindgen-shared/0.2.130) | 0.2.130 | MIT OR Apache-2.0 | 2 |
| [wasm-streams](https://crates.io/crates/wasm-streams/0.5.0) | 0.5.0 | MIT OR Apache-2.0 | 2 |
| [wayland-backend](https://crates.io/crates/wayland-backend/0.3.17) | 0.3.17 | MIT | 1 |
| [wayland-client](https://crates.io/crates/wayland-client/0.31.15) | 0.31.15 | MIT | 1 |
| [wayland-protocols](https://crates.io/crates/wayland-protocols/0.32.13) | 0.32.13 | MIT | 2 |
| [wayland-scanner](https://crates.io/crates/wayland-scanner/0.31.11) | 0.31.11 | MIT | 1 |
| [wayland-sys](https://crates.io/crates/wayland-sys/0.31.11) | 0.31.11 | MIT | 1 |
| [web-sys](https://crates.io/crates/web-sys/0.3.107) | 0.3.107 | MIT OR Apache-2.0 | 2 |
| [web-time](https://crates.io/crates/web-time/1.1.0) | 1.1.0 | MIT OR Apache-2.0 | 2 |
| [web_atoms](https://crates.io/crates/web_atoms/0.3.0) | 0.3.0 | MIT OR Apache-2.0 | 2 |
| [webbrowser](https://crates.io/crates/webbrowser/1.2.8) | 1.2.8 | MIT OR Apache-2.0 | 2 |
| [webkit2gtk](https://crates.io/crates/webkit2gtk/3.1.0) | 3.1.0 | MIT | 1 |
| [webkit2gtk-sys](https://crates.io/crates/webkit2gtk-sys/3.1.0) | 3.1.0 | MIT | 1 |
| [webview2-com](https://crates.io/crates/webview2-com/0.39.1) | 0.39.1 | MIT | 1 |
| [webview2-com-macros](https://crates.io/crates/webview2-com-macros/0.8.1) | 0.8.1 | MIT | 1 |
| [webview2-com-sys](https://crates.io/crates/webview2-com-sys/0.39.1) | 0.39.1 | MIT | 1 |
| [winapi](https://crates.io/crates/winapi/0.3.9) | 0.3.9 | MIT/Apache-2.0 | 2 |
| [winapi-i686-pc-windows-gnu](https://crates.io/crates/winapi-i686-pc-windows-gnu/0.4.0) | 0.4.0 | MIT/Apache-2.0 | 1 |
| [winapi-util](https://crates.io/crates/winapi-util/0.1.11) | 0.1.11 | Unlicense OR MIT | 3 |
| [winapi-x86_64-pc-windows-gnu](https://crates.io/crates/winapi-x86_64-pc-windows-gnu/0.4.0) | 0.4.0 | MIT/Apache-2.0 | 1 |
| [window-vibrancy](https://crates.io/crates/window-vibrancy/0.8.1) | 0.8.1 | Apache-2.0 OR MIT | 3 |
| [windows](https://crates.io/crates/windows/0.62.2) | 0.62.2 | MIT OR Apache-2.0 | 2 |
| [windows-collections](https://crates.io/crates/windows-collections/0.3.2) | 0.3.2 | MIT OR Apache-2.0 | 2 |
| [windows-core](https://crates.io/crates/windows-core/0.62.2) | 0.62.2 | MIT OR Apache-2.0 | 2 |
| [windows-future](https://crates.io/crates/windows-future/0.3.2) | 0.3.2 | MIT OR Apache-2.0 | 2 |
| [windows-implement](https://crates.io/crates/windows-implement/0.60.2) | 0.60.2 | MIT OR Apache-2.0 | 2 |
| [windows-interface](https://crates.io/crates/windows-interface/0.59.3) | 0.59.3 | MIT OR Apache-2.0 | 2 |
| [windows-link](https://crates.io/crates/windows-link/0.100.0) | 0.100.0 | MIT OR Apache-2.0 | 2 |
| [windows-link](https://crates.io/crates/windows-link/0.101.0) | 0.101.0 | MIT OR Apache-2.0 | 2 |
| [windows-link](https://crates.io/crates/windows-link/0.2.1) | 0.2.1 | MIT OR Apache-2.0 | 2 |
| [windows-numerics](https://crates.io/crates/windows-numerics/0.3.1) | 0.3.1 | MIT OR Apache-2.0 | 2 |
| [windows-result](https://crates.io/crates/windows-result/0.4.1) | 0.4.1 | MIT OR Apache-2.0 | 2 |
| [windows-strings](https://crates.io/crates/windows-strings/0.5.1) | 0.5.1 | MIT OR Apache-2.0 | 2 |
| [windows-sys](https://crates.io/crates/windows-sys/0.101.0) | 0.101.0 | MIT OR Apache-2.0 | 2 |
| [windows-sys](https://crates.io/crates/windows-sys/0.45.0) | 0.45.0 | MIT OR Apache-2.0 | 2 |
| [windows-sys](https://crates.io/crates/windows-sys/0.52.0) | 0.52.0 | MIT OR Apache-2.0 | 2 |
| [windows-sys](https://crates.io/crates/windows-sys/0.59.0) | 0.59.0 | MIT OR Apache-2.0 | 2 |
| [windows-sys](https://crates.io/crates/windows-sys/0.60.2) | 0.60.2 | MIT OR Apache-2.0 | 2 |
| [windows-sys](https://crates.io/crates/windows-sys/0.61.2) | 0.61.2 | MIT OR Apache-2.0 | 2 |
| [windows-targets](https://crates.io/crates/windows-targets/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows-targets](https://crates.io/crates/windows-targets/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows-targets](https://crates.io/crates/windows-targets/0.53.5) | 0.53.5 | MIT OR Apache-2.0 | 2 |
| [windows-threading](https://crates.io/crates/windows-threading/0.2.1) | 0.2.1 | MIT OR Apache-2.0 | 2 |
| [windows-version](https://crates.io/crates/windows-version/0.1.7) | 0.1.7 | MIT OR Apache-2.0 | 2 |
| [windows_aarch64_gnullvm](https://crates.io/crates/windows_aarch64_gnullvm/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows_aarch64_gnullvm](https://crates.io/crates/windows_aarch64_gnullvm/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_aarch64_gnullvm](https://crates.io/crates/windows_aarch64_gnullvm/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [windows_aarch64_msvc](https://crates.io/crates/windows_aarch64_msvc/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows_aarch64_msvc](https://crates.io/crates/windows_aarch64_msvc/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_aarch64_msvc](https://crates.io/crates/windows_aarch64_msvc/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [windows_i686_gnu](https://crates.io/crates/windows_i686_gnu/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows_i686_gnu](https://crates.io/crates/windows_i686_gnu/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_i686_gnu](https://crates.io/crates/windows_i686_gnu/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [windows_i686_gnullvm](https://crates.io/crates/windows_i686_gnullvm/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_i686_gnullvm](https://crates.io/crates/windows_i686_gnullvm/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [windows_i686_msvc](https://crates.io/crates/windows_i686_msvc/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows_i686_msvc](https://crates.io/crates/windows_i686_msvc/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_i686_msvc](https://crates.io/crates/windows_i686_msvc/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_gnu](https://crates.io/crates/windows_x86_64_gnu/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_gnu](https://crates.io/crates/windows_x86_64_gnu/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_gnu](https://crates.io/crates/windows_x86_64_gnu/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_gnullvm](https://crates.io/crates/windows_x86_64_gnullvm/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_gnullvm](https://crates.io/crates/windows_x86_64_gnullvm/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_gnullvm](https://crates.io/crates/windows_x86_64_gnullvm/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_msvc](https://crates.io/crates/windows_x86_64_msvc/0.42.2) | 0.42.2 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_msvc](https://crates.io/crates/windows_x86_64_msvc/0.52.6) | 0.52.6 | MIT OR Apache-2.0 | 2 |
| [windows_x86_64_msvc](https://crates.io/crates/windows_x86_64_msvc/0.53.1) | 0.53.1 | MIT OR Apache-2.0 | 2 |
| [winnow](https://crates.io/crates/winnow/1.0.5) | 1.0.5 | MIT | 1 |
| [winreg](https://crates.io/crates/winreg/0.56.0) | 0.56.0 | MIT | 1 |
| [wit-bindgen](https://crates.io/crates/wit-bindgen/0.57.1) | 0.57.1 | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | 3 |
| [writeable](https://crates.io/crates/writeable/0.6.4) | 0.6.4 | Unicode-3.0 | 1 |
| [wry](https://crates.io/crates/wry/0.58.2) | 0.58.2 | Apache-2.0 OR MIT | 3 |
| [x11](https://crates.io/crates/x11/2.21.0) | 2.21.0 | MIT | 1 |
| [x11-dl](https://crates.io/crates/x11-dl/2.21.0) | 2.21.0 | MIT | 1 |
| [xdg-home](https://crates.io/crates/xdg-home/1.3.0) | 1.3.0 | MIT | 1 |
| [yoke](https://crates.io/crates/yoke/0.8.4) | 0.8.4 | Unicode-3.0 | 1 |
| [yoke-derive](https://crates.io/crates/yoke-derive/0.8.4) | 0.8.4 | Unicode-3.0 | 1 |
| [zbus](https://crates.io/crates/zbus/4.4.0) | 4.4.0 | MIT | 1 |
| [zbus](https://crates.io/crates/zbus/5.19.0) | 5.19.0 | MIT | 1 |
| [zbus_macros](https://crates.io/crates/zbus_macros/4.4.0) | 4.4.0 | MIT | 1 |
| [zbus_macros](https://crates.io/crates/zbus_macros/5.19.0) | 5.19.0 | MIT | 1 |
| [zbus_names](https://crates.io/crates/zbus_names/3.0.0) | 3.0.0 | MIT | 1 |
| [zbus_names](https://crates.io/crates/zbus_names/4.3.5) | 4.3.5 | MIT | 1 |
| [zcheapstr](https://crates.io/crates/zcheapstr/1.4.0) | 1.4.0 | MIT | 1 |
| [zerocopy](https://crates.io/crates/zerocopy/0.8.66) | 0.8.66 | BSD-2-Clause OR Apache-2.0 OR MIT | 3 |
| [zerocopy-derive](https://crates.io/crates/zerocopy-derive/0.8.66) | 0.8.66 | BSD-2-Clause OR Apache-2.0 OR MIT | 3 |
| [zerofrom](https://crates.io/crates/zerofrom/0.1.8) | 0.1.8 | Unicode-3.0 | 1 |
| [zerofrom-derive](https://crates.io/crates/zerofrom-derive/0.1.8) | 0.1.8 | Unicode-3.0 | 1 |
| [zeroize](https://crates.io/crates/zeroize/1.9.1) | 1.9.1 | Apache-2.0 OR MIT | 2 |
| [zeroize_derive](https://crates.io/crates/zeroize_derive/1.5.0) | 1.5.0 | Apache-2.0 OR MIT | 2 |
| [zerotrie](https://crates.io/crates/zerotrie/0.2.5) | 0.2.5 | Unicode-3.0 | 1 |
| [zerovec](https://crates.io/crates/zerovec/0.11.9) | 0.11.9 | Unicode-3.0 | 1 |
| [zerovec-derive](https://crates.io/crates/zerovec-derive/0.11.7) | 0.11.7 | Unicode-3.0 | 1 |
| [zlib-rs](https://crates.io/crates/zlib-rs/0.6.10) | 0.6.10 | Zlib | 1 |
| [zmij](https://crates.io/crates/zmij/1.0.23) | 1.0.23 | MIT | 1 |
| [zvariant](https://crates.io/crates/zvariant/4.2.0) | 4.2.0 | MIT | 1 |
| [zvariant](https://crates.io/crates/zvariant/5.15.1) | 5.15.1 | MIT | 1 |
| [zvariant_derive](https://crates.io/crates/zvariant_derive/4.2.0) | 4.2.0 | MIT | 1 |
| [zvariant_derive](https://crates.io/crates/zvariant_derive/5.15.1) | 5.15.1 | MIT | 1 |
| [zvariant_utils](https://crates.io/crates/zvariant_utils/2.1.0) | 2.1.0 | MIT | 1 |
| [zvariant_utils](https://crates.io/crates/zvariant_utils/4.2.0) | 4.2.0 | MIT | 1 |
