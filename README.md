# SatoshiTrace 📦

> A permissionless, on-chain supply chain tracker — log every step of a product's journey on the Stacks blockchain, verifiable by anyone in the world.

SatoshiTrace is an open-source supply chain tracking protocol built in Clarity on Stacks. Manufacturers, distributors, retailers, and end consumers can all log and verify product checkpoints on-chain — no central database, no gatekeeper, no single point of failure. Every product gets a permanent, tamper-proof journey recorded on Bitcoin's most powerful smart contract layer.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Who Is SatoshiTrace For](#who-is-satoshitrace-for)
- [How It Works](#how-it-works)
- [Architecture](#architecture)
- [Product Lifecycle](#product-lifecycle)
- [Contract Reference](#contract-reference)
- [Getting Started](#getting-started)
- [Registering a Product](#registering-a-product)
- [Logging a Checkpoint](#logging-a-checkpoint)
- [Verifying a Product](#verifying-a-product)
- [Transferring Ownership](#transferring-ownership)
- [Flagging & Disputes](#flagging--disputes)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

Global supply chains are broken by opacity. Consumers have no way to verify where a product came from, who handled it, or whether it is genuine. Manufacturers cannot prove authenticity. Retailers cannot prove safe handling. Regulators cannot audit without expensive third-party intermediaries.

SatoshiTrace fixes this by putting the entire product journey on-chain. Every product is registered with a unique on-chain ID. Every time it changes hands, crosses a border, clears a warehouse, or reaches a shelf — anyone involved can log a checkpoint. The result is an immutable, public, end-to-end record of a product's life from creation to consumer.

No login. No API key. No corporate account. Just a Stacks wallet and the truth.

---

## Features

- 📦 **Product registration** — create an on-chain identity for any physical product
- 🗺️ **Permissionless checkpoints** — anyone with a Stacks wallet can log a product event
- 🔗 **Immutable journey log** — checkpoints are permanent and cannot be edited or deleted
- 👤 **Ownership transfers** — track custody changes between manufacturers, distributors, and retailers
- 🔍 **Public verification** — any consumer can scan a QR code and read the full product history
- 🏷️ **Custom metadata** — attach location, temperature, handler, notes, and more to each checkpoint
- 🚨 **Flagging system** — anyone can raise a dispute flag on a suspicious checkpoint
- 📊 **Product status tracking** — products move through defined lifecycle stages
- 🏭 **Multi-party support** — manufacturers, distributors, retailers, and consumers all supported
- 🧪 **Full Clarinet test suite**

---

## Who Is SatoshiTrace For

### Manufacturers
Register products at the point of creation. Attach batch numbers, production dates, certifications, and origin data. Prove authenticity to downstream partners and consumers without relying on paper certificates.

### Retailers & Distributors
Log receipt, inspection, and dispatch events. Prove safe handling and cold chain compliance. Transfer custody on-chain when goods change hands. Build consumer trust by linking products to a verifiable public record.

### End Consumers
Scan a product's QR code or enter its SatoshiTrace ID to see the complete journey — where it was made, who handled it, how long it spent in transit, and whether any flags have been raised. No app download required — just a browser and the Stacks explorer.

---

## How It Works

```
Manufacturer                  Distributor                Retailer               Consumer
     │                             │                         │                      │
     │  register-product           │                         │                      │
     │─────────────────►Contract   │                         │                      │
     │◄─ product-id ──────────────│                         │                      │
     │                             │                         │                      │
     │  log-checkpoint             │                         │                      │
     │  (MANUFACTURED)             │                         │                      │
     │────────────────────────────►│                         │                      │
     │                             │                         │                      │
     │  transfer-ownership ────────►│                        │                      │
     │                             │  log-checkpoint         │                      │
     │                             │  (IN_TRANSIT)           │                      │
     │                             │────────────────────────►│                      │
     │                             │                         │                      │
     │                             │  transfer-ownership ────►│                     │
     │                             │                         │  log-checkpoint      │
     │                             │                         │  (RECEIVED)          │
     │                             │                         │──────────────────────►
     │                             │                         │                      │
     │                             │                         │               verify-product
     │                             │                         │               (reads full history)
```

---

## Architecture

SatoshiTrace is a single Clarity contract. Products, checkpoints, ownership records, and flags are all stored in on-chain maps.

```
┌───────────────────────────────────────────────────────────────┐
│                      satoshitrace.clar                        │
│                                                               │
│  ┌─────────────────────┐   ┌──────────────────────────────┐  │
│  │    Product Map      │   │      Checkpoint Map          │  │
│  │  product-id → {     │   │  {product-id, seq} → {       │  │
│  │    name,            │   │    logger,                   │  │
│  │    description,     │   │    stage,                    │  │
│  │    origin,          │   │    location,                 │  │
│  │    creator,         │   │    notes,                    │  │
│  │    current-owner,   │   │    timestamp (block-height), │  │
│  │    status,          │   │    metadata-uri,             │  │
│  │    checkpoint-count,│   │    flagged                   │  │
│  │    created-at,      │   │  }                           │  │
│  │    metadata-uri     │   └──────────────────────────────┘  │
│  │  }                  │                                      │
│  └─────────────────────┘   ┌──────────────────────────────┐  │
│                            │       Flag Map               │  │
│  ┌─────────────────────┐   │  {product-id, seq, flagger}  │  │
│  │  Ownership History  │   │   → {reason, block-height}   │  │
│  │  {product-id, seq}  │   └──────────────────────────────┘  │
│  │   → {from, to,      │                                      │
│  │      block-height}  │   ┌──────────────────────────────┐  │
│  └─────────────────────┘   │     Product ID Counter       │  │
│                            │  (auto-incrementing uint)    │  │
│                            └──────────────────────────────┘  │
└───────────────────────────────────────────────────────────────┘
```

---

## Product Lifecycle

Every product moves through defined stages. Any logger can advance a product to the next appropriate stage.

```
REGISTERED
    │
    ▼
MANUFACTURED
    │
    ▼
QUALITY_CHECKED
    │
    ▼
IN_TRANSIT
    │
    ▼
CUSTOMS_CLEARED   (optional)
    │
    ▼
WAREHOUSED        (optional, repeatable)
    │
    ▼
RECEIVED
    │
    ▼
ON_SHELF
    │
    ▼
SOLD
    │
    ▼
DELIVERED         (end state)
```

Additional stages that can occur at any point:

| Stage | Description |
|---|---|
| `RECALLED` | Product has been recalled by manufacturer or authority |
| `DAMAGED` | Product damaged in transit or storage |
| `RETURNED` | Product returned by retailer or consumer |
| `DESTROYED` | Product destroyed at end of life |
| `DISPUTED` | Product flagged with an unresolved dispute |

---

## Contract Reference

### Public Functions

#### `register-product`
Create a new on-chain product identity. Returns a unique product ID.

```clarity
(define-public (register-product
  (name (string-utf8 128))
  (description (string-utf8 512))
  (origin (string-utf8 128))
  (metadata-uri (optional (string-utf8 256))))
```

| Parameter | Description |
|---|---|
| `name` | Product name (e.g. "Organic Arabica Coffee Batch #4421") |
| `description` | Full product description |
| `origin` | Country or facility of origin |
| `metadata-uri` | Optional link to extended metadata (IPFS, Arweave) |

Returns `(ok product-id)` — save this ID to generate QR codes and labels.

---

#### `log-checkpoint`
Log a new event in a product's journey. Permissionless — any address can call this.

```clarity
(define-public (log-checkpoint
  (product-id uint)
  (stage (string-ascii 32))
  (location (string-utf8 128))
  (notes (string-utf8 512))
  (metadata-uri (optional (string-utf8 256))))
```

| Parameter | Description |
|---|---|
| `product-id` | The product being updated |
| `stage` | Lifecycle stage (e.g. `"IN_TRANSIT"`, `"RECEIVED"`) |
| `location` | Physical location of the event |
| `notes` | Free-text notes (handler name, temperature, batch ref) |
| `metadata-uri` | Optional link to photos, certificates, documents |

---

#### `transfer-ownership`
Transfer custody of a product to a new owner principal.

```clarity
(define-public (transfer-ownership
  (product-id uint)
  (new-owner principal)
  (notes (string-utf8 256)))
```

Only the current owner of a product can transfer it. Transfers are logged automatically as a checkpoint.

---

#### `flag-checkpoint`
Raise a dispute flag on a specific checkpoint. Permissionless — any address can flag.

```clarity
(define-public (flag-checkpoint
  (product-id uint)
  (checkpoint-seq uint)
  (reason (string-utf8 256)))
```

---

#### `resolve-flag`
Resolve an open flag on a checkpoint. Only the product's current owner can resolve.

```clarity
(define-public (resolve-flag
  (product-id uint)
  (checkpoint-seq uint)
  (resolution (string-utf8 256)))
```

---

#### `update-product-status`
Update the top-level status of a product (e.g. mark as RECALLED). Only current owner.

```clarity
(define-public (update-product-status
  (product-id uint)
  (status (string-ascii 32)))
```

---

### Read-Only Functions

```clarity
;; Get full product metadata
(define-read-only (get-product (product-id uint)))

;; Get a specific checkpoint by product and sequence number
(define-read-only (get-checkpoint (product-id uint) (seq uint)))

;; Get total number of checkpoints for a product
(define-read-only (get-checkpoint-count (product-id uint)))

;; Get the current owner of a product
(define-read-only (get-current-owner (product-id uint)))

;; Get a specific ownership transfer record
(define-read-only (get-ownership-record (product-id uint) (seq uint)))

;; Get flag details for a checkpoint
(define-read-only (get-flag (product-id uint) (checkpoint-seq uint) (flagger principal)))

;; Check if a product has any unresolved flags
(define-read-only (has-open-flags (product-id uint)))

;; Get total number of products ever registered
(define-read-only (get-product-count))

;; Get the current lifecycle stage of a product
(define-read-only (get-product-stage (product-id uint)))
```

---

### Error Codes

| Code | Constant | Description |
|---|---|---|
| `u400` | `err-product-not-found` | Product ID does not exist |
| `u401` | `err-not-owner` | Caller is not the current product owner |
| `u402` | `err-invalid-stage` | Stage string is not a valid lifecycle stage |
| `u403` | `err-checkpoint-not-found` | Checkpoint sequence does not exist |
| `u404` | `err-already-flagged` | Caller already flagged this checkpoint |
| `u405` | `err-flag-not-found` | No flag found for this caller on this checkpoint |
| `u406` | `err-product-recalled` | Cannot log checkpoints on a recalled product |
| `u407` | `err-product-destroyed` | Cannot log checkpoints on a destroyed product |
| `u408` | `err-invalid-name-length` | Product name exceeds maximum length |
| `u409` | `err-self-transfer` | Cannot transfer ownership to yourself |
| `u410` | `err-invalid-status` | Status string is not a valid product status |

---

## Getting Started

### Prerequisites

- [Clarinet](https://github.com/hirosystems/clarinet) — Clarity development toolchain
- [Hiro Wallet](https://wallet.hiro.so/) — for testnet/mainnet interactions
- Node.js v18+ — for helper scripts and QR code generation
- STX for gas fees

### Installation

```bash
# Clone the repository
git clone https://github.com/your-username/satoshitrace.git
cd satoshitrace

# Install dependencies
npm install

# Verify contracts compile
clarinet check

# Run the test suite
clarinet test
```

---

## Registering a Product

Any manufacturer can register a product and receive a permanent on-chain ID:

```clarity
;; Register a new product
(contract-call? .satoshitrace register-product
  u"Organic Arabica Coffee Batch #4421"
  u"Single-origin beans from Yirgacheffe, Ethiopia. Roasted 2026-02-10."
  u"Yirgacheffe, Ethiopia"
  (some u"ipfs://QmProductMetadataHashHere"))
```

Returns `(ok u1)` — your product ID is `1`.

### Generate a QR Code

Use the included script to generate a printable QR code label linking to the product's public page:

```bash
node scripts/generate-qr.js --product-id 1 --network mainnet
# → Saves qr-product-1.png to /output
```

Print and attach to your physical product. Anyone who scans it will see the full on-chain journey.

---

## Logging a Checkpoint

Anyone with a Stacks wallet can log a checkpoint — no registration or permission required:

```clarity
;; Manufacturer logs initial production
(contract-call? .satoshitrace log-checkpoint
  u1
  "MANUFACTURED"
  u"Yirgacheffe Processing Station, Ethiopia"
  u"Washed process. Moisture content 11.2%. Lot #ETH-2026-4421."
  (some u"ipfs://QmCertificateHashHere"))

;; Distributor logs receipt at port
(contract-call? .satoshitrace log-checkpoint
  u1
  "CUSTOMS_CLEARED"
  u"Port of Lagos, Nigeria"
  u"Cleared customs. Container temp maintained at 18°C throughout transit."
  none)

;; Retailer logs receipt at store
(contract-call? .satoshitrace log-checkpoint
  u1
  "ON_SHELF"
  u"FreshMart Victoria Island, Lagos"
  u"Stocked in aisle 4. Best before 2026-08-10."
  none)
```

Each checkpoint is permanently appended to the product's history and cannot be altered.

---

## Verifying a Product

End consumers can verify any product's full journey using:

**1. Stacks Explorer**
Search for the SatoshiTrace contract and query `get-product` with the product ID.

**2. CLI**
```bash
node scripts/verify-product.js --product-id 1 --network mainnet
```

Output:
```
SatoshiTrace Product Verification
══════════════════════════════════
Product ID:    1
Name:          Organic Arabica Coffee Batch #4421
Origin:        Yirgacheffe, Ethiopia
Creator:       SP1234...manufacturer
Current Owner: SP5678...retailer
Status:        ON_SHELF
Open Flags:    None ✅

Journey (4 checkpoints):
─────────────────────────────────────────────────────
#1 | MANUFACTURED     | Block 142301 | Yirgacheffe Processing Station
   | Washed process. Moisture content 11.2%. Lot #ETH-2026-4421.
#2 | IN_TRANSIT       | Block 143100 | Djibouti Port
   | Loaded into refrigerated container. Temp 18°C.
#3 | CUSTOMS_CLEARED  | Block 144820 | Port of Lagos, Nigeria
   | Cleared customs. Container temp maintained at 18°C.
#4 | ON_SHELF         | Block 145210 | FreshMart Victoria Island, Lagos
   | Stocked in aisle 4. Best before 2026-08-10.
```

**3. Web UI** *(coming soon)*
Scan the QR code on the product packaging to open a browser-based product page showing the full journey visually.

---

## Transferring Ownership

Custody transfers are logged automatically as checkpoints:

```clarity
;; Manufacturer transfers to distributor
(contract-call? .satoshitrace transfer-ownership
  u1
  'SPDistributorAddress...
  u"Handoff at Addis Ababa warehouse. 500kg batch included.")
```

After this call:
- The distributor becomes the `current-owner`
- A transfer checkpoint is auto-logged with block height
- The full ownership history remains queryable on-chain

---

## Flagging & Disputes

Anyone who spots something suspicious can flag a checkpoint:

```clarity
;; Consumer flags a suspicious checkpoint
(contract-call? .satoshitrace flag-checkpoint
  u1
  u3
  u"Temperature log shows spike to 35°C during transit — cold chain may be broken.")
```

The product will show `Open Flags: 1 ⚠️` on all verification queries until the current owner resolves it:

```clarity
;; Owner resolves the flag with explanation
(contract-call? .satoshitrace resolve-flag
  u1
  u3
  u"Temperature spike was a sensor malfunction. Third-party lab test confirms product integrity. Report at ipfs://Qm...")
```

Flags and resolutions are both permanently on-chain — consumers can read the full dispute history.

---

## Project Structure

```
satoshitrace/
├── contracts/
│   └── satoshitrace.clar           # Main supply chain contract
├── tests/
│   └── satoshitrace_test.ts        # Full Clarinet test suite
├── scripts/
│   ├── register-product.ts         # CLI: register a new product
│   ├── log-checkpoint.ts           # CLI: log a checkpoint
│   ├── transfer-ownership.ts       # CLI: transfer product custody
│   ├── verify-product.ts           # CLI: print full product journey
│   ├── flag-checkpoint.ts          # CLI: raise a dispute flag
│   ├── resolve-flag.ts             # CLI: resolve a dispute flag
│   └── generate-qr.js              # Generate QR code label for product
├── deployments/
│   ├── devnet.yaml
│   ├── testnet.yaml
│   └── mainnet.yaml
├── settings/
│   └── Devnet.toml
├── Clarinet.toml
├── package.json
└── README.md
```

---

## Testing

```bash
# Run all tests
clarinet test

# Run with coverage report
clarinet test --coverage

# Open interactive Clarinet console
clarinet console
```

### Test coverage includes

- Product registration and ID assignment
- Permissionless checkpoint logging by any address
- Checkpoint sequence increments correctly
- Ownership transfer — new owner recorded, history preserved
- Non-owner cannot transfer ownership
- Flagging a checkpoint by any address
- Duplicate flag from same address rejected
- Owner resolves flag successfully
- Non-owner cannot resolve flag
- Checkpoint logging blocked on RECALLED product
- Checkpoint logging blocked on DESTROYED product
- Invalid stage string rejected
- Self-transfer rejected
- Full product journey queryable end-to-end
- All error codes triggered and verified

---

## Roadmap

- [x] Product registration with unique on-chain ID
- [x] Permissionless checkpoint logging
- [x] Ownership transfer with automatic checkpoint
- [x] Flagging and dispute resolution system
- [x] Full product lifecycle stages
- [ ] Web UI with QR code scanning
- [ ] IPFS metadata pinning integration
- [ ] Batch product registration (register 1000 units at once)
- [ ] Product grouping — link individual units to a batch/lot
- [ ] Verified logger badges — opt-in KYC for trusted checkpoint loggers
- [ ] Consumer review layer — leave a rating after purchase
- [ ] Export full journey as a PDF certificate
- [ ] IoT sensor integration — auto-log temperature and GPS checkpoints
- [ ] Integration with QuorumStack — require multisig approval for ownership transfers above a value threshold
- [ ] Mobile app with NFC tag support

---

## Contributing

Contributions are welcome. To get started:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Write tests for your changes
4. Ensure all tests pass (`clarinet test`)
5. Open a pull request with a clear description

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before submitting.

---

## License

SatoshiTrace is open source under the [MIT License](./LICENSE).

---

Built with ❤️ on [Stacks](https://stacks.co) — Bitcoin's most powerful smart contract layer.
