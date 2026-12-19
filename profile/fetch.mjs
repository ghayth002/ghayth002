// Reads public GitHub numbers with the GraphQL API and saves them to profile/data/github.json.
// No GITHUB_TOKEN: prints a message and exits cleanly (the cards then use labelled sample data).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(await fs.readFile(path.join(root, 'profile/config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping fetch. Cards will use sample data.');
  process.exit(0);
}

const query = `
query($login:String!){
  user(login:$login){
    followers{ totalCount }
    pullRequests{ totalCount }
    issues{ totalCount }
    repositories(ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false, first:100){
      totalCount
      nodes{
        stargazerCount
        languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name } } }
      }
    }
    contributionsCollection{
      totalCommitContributions
      contributionCalendar{
        totalContributions
        weeks{ contributionDays{ date contributionCount } }
      }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
  body: JSON.stringify({ query, variables: { login: cfg.username } }),
});
const json = await res.json();
if (!res.ok || json.errors || !json.data?.user) {
  console.error('GitHub API error:', JSON.stringify(json.errors ?? json).slice(0, 500));
  process.exit(1);
}
const u = json.data.user;
const langs = new Map();
let stars = 0;
for (const r of u.repositories.nodes) {
  stars += r.stargazerCount;
  for (const e of r.languages.edges) langs.set(e.node.name, (langs.get(e.node.name) ?? 0) + e.size);
}
const out = {
  login: cfg.username,
  generated: new Date().toISOString(),
  totals: {
    commits: u.contributionsCollection.totalCommitContributions,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    stars,
    repos: u.repositories.totalCount,
    followers: u.followers.totalCount,
  },
  languages: [...langs].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
  calendar: {
    total: u.contributionsCollection.contributionCalendar.totalContributions,
    weeks: u.contributionsCollection.contributionCalendar.weeks.map((w) =>
      w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })),
    ),
  },
};
await fs.mkdir(path.join(root, 'profile/data'), { recursive: true });
await fs.writeFile(path.join(root, 'profile/data/github.json'), JSON.stringify(out));
console.log(`Saved data: ${out.totals.repos} repos, ${out.calendar.total} contributions in the last year.`);
