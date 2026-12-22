# Distributions

| Distribution | Source | Foundry | PF1 | Dependencies | Package command |
| --- | --- | --- | --- | --- | --- |
| PF1 v11, 0.1.4 | Root `module.json`, `scripts/`, `styles/` | 13 | 11.11–11.x | Advanced Templates PF1, libWrapper | `npm run package:v11` |
| PF1 v12, 0.2.0-alpha.5 | `pf1-v12/` | 14.370-14.x | 12.0-12.x | None | `npm run package:v12` |

`npm run package` builds both (Node 24 and PowerShell 7). Output archives and separate manifests are in `dist/`, with `-pf1-v11` and `-pf1-v12` suffixes. Existing versioned ZIPs remain available. The v11 system compatibility now has an explicit 11.x upper bound; its runtime code is unchanged.

Both distributions deliberately retain the `pf1-additional-templates` module ID, so existing action flags survive system migration. Install one distribution per Foundry user-data directory. Replace the old module directory when upgrading to avoid stale files. Use a separate Foundry v14 installation and user-data directory for v12 testing.

The v12 build uses Region documents, native cone/ring shapes, polygon geometry, and PF1's `pf1.action.template.configure` hook. It does not load the legacy measured-template implementation. Neither Advanced Templates PF1 nor libWrapper is required by v12.

These are manual distributions; no release hosting or remote manifest URLs have been configured. Publish the two manifests at separate stable URLs when hosting becomes available.
