// Builds the committed source and records dist as one commit on the local gh-pages branch. It never pushes.
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const index = resolve(".git/release-index"), env = { ...process.env, GIT_INDEX_FILE: index };
const git = (args, options) => execFileSync("git", args, { encoding: "utf8", ...options }).trim();
if (git(["status", "--porcelain"])) throw new Error("Commit or stash your changes first.");
execFileSync("npm", ["run", "build"], { stdio: "inherit" }); writeFileSync("dist/.nojekyll", "");
rmSync(index, { force: true });
git(["--work-tree=dist", "add", "-A", "-f", "."], { env });
const tree = git(["write-tree"], { env }); rmSync(index, { force: true });
let parent = []; try { parent = ["-p", git(["rev-parse", "--verify", "-q", "gh-pages"])]; } catch { /* first release */ }
const commit = git(["commit-tree", tree, ...parent, "-m", `Release ${JSON.parse(git(["show", "HEAD:package.json"])).version} from ${git(["rev-parse", "--short", "HEAD"])}`]);
git(["update-ref", "refs/heads/gh-pages", commit]); console.log(`gh-pages is ${commit.slice(0, 7)}. Publish with: git push origin gh-pages`);
