# Visual Edit for Paseo

An independent local visual-editing plugin for stock Paseo. The workspace panel starts a restricted, separately provisioned Glide runtime and opens Paseo's native desktop browser. The scope is direct edits to a trusted development checkout, not a replacement IDE or a remote browser system.

## Repository and runtime

- This repository contains the original MIT wrapper only. Its upstream editor is [Glide](https://github.com/SrivarsanK/Glide) (Apache-2.0). Review the exact compatible upstream revision and the README before changing runtime integration. Do not vendor or silently download upstream tools.
- Keep plugin source in this repository; keep installation state, pinned runtime builds, project files, credentials, logs and test artifacts outside Git in their owning private directories. Do not add local paths, personal records or credentials to public source.
- Use only documented Paseo plugin APIs. Keep native host behavior intact. No base app fork, custom agent/controller, public tunneling, or agent configuration changes.
- Agentation is an optional user-installed development component, not a bundled dependency. Preserve its applicable license and no-endpoint default.

## Verify and release

- Typecheck against the supported public Paseo SDK. Review the exact modified source and validate development-only React integration, staged write/apply, exact undo, stale-source refusal, workspace isolation, unauthorized access rejection, stop/archive cleanup, and production build without instrumentation using disposable fixtures.
- Keep the editor host-loopback only and preserve Glide’s distinct editor/preview origins. Do not enable remoteAccess or expose editor ports. Avoid broad browser or agent permissions. Verify sensitive login and remote workflows separately before claiming support.
- Use an explicit reviewable branch/PR for changes; publication, installation, runtime upgrade and targeted reload are distinct actions. Preserve existing sessions and other plugins. Do not restart the daemon or alter production projects for routine plugin work.
- Keep the README accurate about verified platforms and known limitations. Do not claim physical mobile or desktop UI testing without evidence.
