# Supertime $TIME Node

A lightweight, permissionless Proof-of-Elapsed-Time node anyone can run.
One verified 60-second epoch of continuous presence mints **1 `$TIME`**.

## Run locally (zero external dependencies)

```bash
node node/time-node.mjs
```

Or via npm:

```bash
npm run time:node
```

## Bind a `.st` handle or wallet and anchor to a relay

```bash
node node/time-node.mjs --beneficiary yourname.st --relay https://supertime.wtf
```

## Verify your local ledger

```bash
node node/time-node.mjs --status
node node/time-node.mjs --verify
```
