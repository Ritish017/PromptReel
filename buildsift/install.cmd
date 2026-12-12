@echo off
setlocal
pushd "%~dp0" || exit /b 1
node --test test.mjs || goto failed
call codex mcp add buildsift -- node "%~dp0server.mjs" || goto failed
call codex mcp get buildsift --json | node -e "const c=JSON.parse(require('fs').readFileSync(0,'utf8')); if(!c.enabled || !c.transport.args.includes(process.argv[1])) process.exit(1)" "%~dp0server.mjs" || goto failed
echo BuildSift is configured. Start a new Codex session.
popd
exit /b 0
:failed
echo Installation failed. Check Node 24, Codex CLI and config permissions.
popd
exit /b 1
