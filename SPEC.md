# VAULT — Threat Research Playground

**What it is:** A security research platform where users deploy and exploit vulnerable contract scenarios, have AI analyze the attack in real-time, and submit findings to a shared research queue.

**Core loop:**
1. User picks a scenario (e.g., reentrancy, oracle manipulation)
2. SDK deploys victim + attacker contracts to local Anvil chain
3. User executes the exploit
4. AI observes the tx trace and classifies the threat
5. User submits findings as JSON → stored for review

**Target users:** Security researchers, smart contract devs, red teamers, students

---

## Architecture

```
vault/
├── contracts/               # Solidity contracts
│   ├── SubmissionRegistry.sol   # Onchain submission anchor
│   └── templates/           # Exploitable victim contracts
│       ├── ReentrancyVault.sol
│       ├── OracleManipulation.sol
│       └── AccessControlBypass.sol
├── sdk/                    # TypeScript SDK
│   ├── src/
│   │   ├── index.ts         # Main entry
│   │   ├── scenario.ts      # Deploy & run a scenario
│   │   ├── ai.ts           # Send tx trace → Bankr → classification
│   │   ├── submit.ts       # Package & submit findings JSON
│   │   └── types.ts        # Shared types
│   └── package.json
├── cli/                    # CLI runner
│   └── vault.ts
├── api/                    # Submission receiver (Express)
│   ├── server.ts
│   └── submissions/        # Stored JSON submissions
└── README.md
```

---

## Contract: SubmissionRegistry

**Purpose:** Anchor a hash of each submission onchain so findings can't be tampered with retroactively.

```solidity
contract SubmissionRegistry {
    struct Submission {
        bytes32 scenarioHash;     // hash of scenario type
        bytes32 findingsHash;     // hash of full findings JSON
        address submitter;
        uint64 timestamp;
        string ipfsCid;          // optional IPFS reference
    }

    mapping(bytes32 => Submission) public submissions;
    bytes32[] public allSubmissionIds;

    function register(
        bytes32 scenarioHash,
        bytes32 findingsHash,
        string calldata ipfsCid
    ) external returns (bytes32 id) { ... }

    function getSubmission(bytes32 id) external view returns (Submission memory) { ... }
}
```

**Chain:** Base Sepolia (84532)

---

## Scenarios (MVP)

### 1. ReentrancyVault
- **Type:** reentrancy
- **Severity:** 8/10
- **Victim:** A vault that doesn't follow CEI pattern — `withdraw()` calls `user.call{value}()` before updating balance
- **Attack:** Attacker contract re-enters `withdraw()` via `receive()` to drain funds

### 2. OracleManipulation
- **Type:** oracle manipulation
- **Severity:** 8/10
- **Victim:** A contract that reads Uniswap TWAP but doesn't check sanity bounds
- **Attack:** Flash loan to manipulate the TWAP price, then drain a collateralized position

### 3. AccessControlBypass
- **Type:** access control
- **Severity:** 7/10
- **Victim:** A contract where `onlyOwner` modifier uses `msg.sender` directly instead of OpenZeppelin's AccessControl
- **Attack:** Front-run ownership claim with `transferOwnership`

---

## AI Analysis Flow

1. User submits a transaction hash from the exploit
2. SDK fetches the tx trace from Anvil/Base Sepolia RPC
3. SDK sends trace + scenario context to **Bankr LLM Gateway** (`llm.bankr.bot`)
4. Prompt: classify attack pattern, rate severity, identify root cause, suggest fix
5. AI response parsed as JSON:
```json
{
  "classification": "Reentrancy — severity 8/10",
  "attackPattern": "Cross-function reentrancy via receive()",
  "rootCause": "Vault.withdraw() calls external contract before updating balance",
  "remediation": "Apply CEI pattern — update balance before external call"
}
```

---

## Submission Format

```json
{
  "version": "1.0",
  "scenario": "reentrancy-vault",
  "chainId": 84532,
  "attackerAddress": "0x...",
  "victimAddress": "0x...",
  "txHash": "0x...",
  "blockNumber": 12345678,
  "aiAnalysis": {
    "classification": "Reentrancy — severity 8/10",
    "attackPattern": "...",
    "rootCause": "...",
    "remediation": "..."
  },
  "submittedBy": "0x...",     // optional ETH address
  "timestamp": "2026-04-21T10:00:00Z",
  "signature": "0x..."         // optional EIP-712 sign from submitter
}
```

POST to `https://api.vault.darksol.net/submit` or submit directly onchain via `SubmissionRegistry.register()`.

---

## CLI Commands

```bash
# List available scenarios
npx vault scenarios

# Run a scenario (deploys contracts, returns addresses)
npx vault run reentrancy-vault

# Analyze a transaction with AI
npx vault analyze 0xtxhash --scenario reentrancy-vault

# Submit findings
npx vault submit findings.json

# Register onchain
npx vault register --findings-hash 0xhashedFindings
```

---

## API Server (Submission Receiver)

**POST /submit**
- Body: JSON submission
- Validates schema
- Stores to `submissions/YYYY-MM-DD/{uuid}.json`
- Returns: `{ id, received: true }`

**GET /submissions**
- Returns list of all submitted findings (for review)

**GET /submissions/:id**
- Returns specific submission

---

## Revenue Model

- **Free tier:** 3 scenarios/day, local Anvil only
- **Pro ($20/mo):** Unlimited scenarios, Base Sepolia deployment, AI analysis, onchain registration, submission dashboard
- **Enterprise:** Team management, private scenario templates, API access, review workflow

---

## Scope for MVP (v0.1.0)

Phase 1 (ship now):
- [x] 3 vulnerable contract templates (no real onchain deployment yet)
- [x] SDK scenario runner for local Anvil
- [x] AI analysis hook via Bankr gateway
- [x] JSON submission export
- [x] Express submission receiver (self-hosted)
- [x] SubmissionRegistry contract (Base Sepolia)

Phase 2 (later):
- [ ] Pro tier with Stripe
- [ ] Submission review dashboard
- [ ] IPFS storage for findings
- [ ] More scenario templates

---

## Branding

**Name:** VAULT
**Tagline:** *Ship it. Break it. Learn.* 🌑
**URL:** vault.darksol.net (future)
**npm:** `@darksol/vault`
