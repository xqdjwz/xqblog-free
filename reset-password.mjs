// 重置后台管理员密码：node reset-password.mjs
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, r));
const user = (await ask('管理员用户名：')).trim() ;
const pw = await ask('新密码（至少 10 位）：');
const pw2 = await ask('再输入一次：');
rl.close();
if (pw.length < 10) { console.log('❌ 密码至少 10 位'); process.exit(1); }
if (pw !== pw2) { console.log('❌ 两次输入不一致'); process.exit(1); }
if (!/^[\w.-]{3,32}$/.test(user)) { console.log('❌ 用户名格式不对'); process.exit(1); }

const salt = randomBytes(16).toString('hex');
const hash = `pbkdf2$${salt}$${pbkdf2Sync(pw, salt, 100000, 32, 'sha256').toString('hex')}`;
const sql = `UPDATE admins SET pass_hash='${hash}' WHERE username='${user}'; DELETE FROM sessions; DELETE FROM login_fail;`;
const run = cmd => execFileSync('npx', ['wrangler', 'd1', 'execute', 'xqblog', '--remote', '--json', '--command', cmd], { encoding: 'utf8' });
const out = JSON.parse(run(sql));
const changed = out?.[0]?.meta?.changes ?? out?.[0]?.results?.length;
const chk = JSON.parse(run(`SELECT COUNT(*) n FROM admins WHERE username='${user}'`));
if (!chk?.[0]?.results?.[0]?.n) { console.log(`❌ 没有找到用户名「${user}」，密码没有改`); process.exit(1); }
const ap = JSON.parse(run(`SELECT value FROM settings WHERE key='admin_path'`))?.[0]?.results?.[0]?.value;
console.log('✅ 密码已重置，所有登录会话已退出，登录锁定已解除');
if (ap) console.log(`后台登录地址：https://你的网站地址/${ap}/login`);
