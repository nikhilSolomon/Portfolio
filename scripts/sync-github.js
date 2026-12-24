// Refreshes content/github.json from the GitHub API. Run with `npm run sync`.
// Set GITHUB_TOKEN to avoid the anonymous rate limit (the Pages workflow does this for you).
import 'dotenv/config';
import { syncGithub } from '../src/github.js';

const d = await syncGithub();
console.log(`Synced ${d.repos.length} repos for ${d.user.login} (${d.repos.filter(r => r.kind === 'utility').length} utilities).`);
