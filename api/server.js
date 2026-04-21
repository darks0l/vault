/**
 * VAULT API Server — Submission Receiver
 *
 * Receives research findings JSON, validates schema, stores to disk.
 * GET /submissions for review queue.
 */

import express from 'express';
import cors from 'cors';
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'fs';
import {join} from 'path';
import {v4 as uuidv4} from 'uuid';

const app = express();
const PORT = process.env.PORT || 3001;
const SUBMISSIONS_DIR = join(process.cwd(), 'submissions');

// ─── Middleware ────────────────────────────────────────────────────────────────

app.use(cors());
app.use(express.json({limit: '1mb'}));

// ─── Validation ────────────────────────────────────────────────────────────────

const VALID_SCENARIOS = new Set([
  'reentrancy-vault',
  'oracle-manipulation',
  'access-control-bypass',
]);

function validateSubmission(body) {
  if (!body || typeof body !== 'object') return 'Missing or invalid body';
  if (body.version !== '1.0') return 'Unsupported version';
  if (!body.scenario || !VALID_SCENARIOS.has(body.scenario)) {
    return `Invalid scenario: ${body.scenario}`;
  }
  if (!body.txHash || !body.txHash.startsWith('0x')) return 'Invalid txHash';
  if (!body.victimAddress || !body.victimAddress.startsWith('0x')) return 'Invalid victimAddress';
  if (!body.aiAnalysis || typeof body.aiAnalysis !== 'object') return 'Missing aiAnalysis';
  return null;
}

// ─── Routes ───────────────────────────────────────────────────────────────────

/** POST /submit — receive and store a submission */
app.post('/submit', (req, res) => {
  const validationError = validateSubmission(req.body);
  if (validationError) {
    return res.status(400).json({error: validationError, received: false});
  }

  const id = uuidv4();
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const dir = join(SUBMISSIONS_DIR, today);
  const filePath = join(dir, `${id}.json`);

  try {
    mkdirSync(dir, {recursive: true});

    const record = {
      id,
      receivedAt: new Date().toISOString(),
      ...req.body,
    };

    writeFileSync(filePath, JSON.stringify(record, null, 2));
    console.log(`[VAULT] Submission received: ${id} | scenario=${req.body.scenario}`);

    res.json({id, received: true, storedAt: record.receivedAt});
  } catch (err) {
    console.error(`[VAULT] Failed to write submission: ${err.message}`);
    res.status(500).json({error: 'Storage failed', received: false});
  }
});

/** GET /submissions — list all submissions */
app.get('/submissions', (req, res) => {
  if (!existsSync(SUBMISSIONS_DIR)) {
    return res.json({submissions: [], total: 0});
  }

  const {readdirSync} = require('fs');
  const {readFile} = require('fs').promises;
  const allFiles = [];

  const dates = readdirSync(SUBMISSIONS_DIR);
  for (const date of dates) {
    const dateDir = join(SUBMISSIONS_DIR, date);
    if (!dateDir.endsWith('.json')) {
      const files = readdirSync(dateDir).filter(f => f.endsWith('.json'));
      for (const file of files) {
        try {
          const content = readFileSync(join(dateDir, file), 'utf8');
          allFiles.push({...JSON.parse(content), id: file.replace('.json', '')});
        } catch {}
      }
    }
  }

  allFiles.sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt));

  const limit = parseInt(req.query.limit || '50');
  const offset = parseInt(req.query.offset || '0');
  const page = allFiles.slice(offset, offset + limit);

  res.json({
    submissions: page,
    total: allFiles.length,
    limit,
    offset,
  });
});

/** GET /submissions/:id — get specific submission */
app.get('/submissions/:id', (req, res) => {
  const {id} = req.params;

  // Search all date directories
  if (!existsSync(SUBMISSIONS_DIR)) {
    return res.status(404).json({error: 'Not found'});
  }

  const {readdirSync} = require('fs');
  const dates = readdirSync(SUBMISSIONS_DIR);
  for (const date of dates) {
    const filePath = join(SUBMISSIONS_DIR, date, `${id}.json`);
    if (existsSync(filePath)) {
      const content = readFileSync(filePath, 'utf8');
      return res.json(JSON.parse(content));
    }
  }

  res.status(404).json({error: 'Not found'});
});

/** GET /health — health check */
app.get('/health', (_, res) => {
  res.json({status: 'ok', timestamp: new Date().toISOString()});
});

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`🌑 VAULT API running on http://localhost:${PORT}`);
  console.log(`   Submissions dir: ${SUBMISSIONS_DIR}`);
});
