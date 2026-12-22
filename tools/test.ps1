$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    # Keep the legacy and region globals in separate processes. The Node runner
    # itself uses no child processes, for managed Windows execution environments.
    & node --test --test-isolation=none 'tests/*.test.mjs'
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    & node --test --test-isolation=none 'tests/v12/*.test.mjs'
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
