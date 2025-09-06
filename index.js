#!/usr/bin/env node

const { program } = require('commander');
const { WindowsClient } = require('./lib/client');
const path = require('path');

program
  .argument('<server-url>', 'WebSocket server URL (e.g., ws://192.168.1.100:8080)')
  .option('-k, --api-key <key>', 'API key for server authentication', 'default-key')
  .option('-c, --cwd <path>', 'working directory to report to server', process.cwd())
  .parse();

const serverUrl = program.args[0];
const options = program.opts();

if (!serverUrl) {
  console.error('Error: Server URL is required');
  program.help();
}

// Validate server URL format
try {
  new URL(serverUrl);
} catch (err) {
  console.error('Error: Invalid server URL format');
  process.exit(1);
}

// Convert CWD to absolute path
const workingDirectory = path.resolve(options.cwd);

console.log('Starting Claude Code Windows Client...');
console.log(`Server: ${serverUrl}`);
console.log(`API Key: ${options.apiKey.substring(0, 8)}...`);
console.log(`Working Directory: ${workingDirectory}`);

const client = new WindowsClient({
  serverUrl,
  apiKey: options.apiKey,
  cwd: workingDirectory
});

client.start().catch(err => {
  console.error('Failed to start client:', err);
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log('Shutting down client...');
  client.stop();
  process.exit(0);
});