# Carrega o ambiente portatil do pendrive (uso: . .\ambiente.ps1)
$RAIZ = $PSScriptRoot
$env:PATH = "$RAIZ\ferramentas\node;$RAIZ\ferramentas\git\cmd;$env:PATH"
$env:npm_config_cache = "$RAIZ\ferramentas\cache\npm"
$env:npm_config_prefix = "$RAIZ\ferramentas\npm-global"
$env:npm_config_update_notifier = 'false'
$env:npm_config_fund = 'false'
$env:ELECTRON_CACHE = "$RAIZ\ferramentas\cache\electron"
$env:ELECTRON_BUILDER_CACHE = "$RAIZ\ferramentas\cache\electron-builder"
$env:TEMP = "$RAIZ\ferramentas\tmp"
$env:TMP = "$RAIZ\ferramentas\tmp"
$env:GIT_CONFIG_GLOBAL = "$RAIZ\ferramentas\gitconfig"
$env:XDG_CONFIG_HOME = "$RAIZ\ferramentas\config"
