const { spawn } = require('child_process');

class PowerShellExecutor {
  constructor(options = {}) {
    this.cwd = options.cwd || process.cwd();
    this.timeout = options.timeout || 60000; // 60 seconds default
  }

  async execute(command) {
    return new Promise((resolve, reject) => {
      console.log(`Executing: ${command}`);
      
      // Spawn PowerShell process
      const ps = spawn('powershell.exe', [
        '-NoProfile',
        '-NonInteractive', 
        '-ExecutionPolicy', 'Bypass',
        '-Command', command
      ], {
        cwd: this.cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      });

      let stdout = '';
      let stderr = '';
      let timedOut = false;

      // Set up timeout
      const timeoutId = setTimeout(() => {
        timedOut = true;
        ps.kill();
      }, this.timeout);

      // Collect stdout
      ps.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      // Collect stderr
      ps.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      // Handle process completion
      ps.on('close', (code) => {
        clearTimeout(timeoutId);
        
        if (timedOut) {
          reject(new Error('Command timed out'));
          return;
        }

        const result = {
          success: code === 0,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: code
        };

        console.log(`Command completed with exit code: ${code}`);
        if (result.stdout) console.log(`STDOUT: ${result.stdout.substring(0, 200)}${result.stdout.length > 200 ? '...' : ''}`);
        if (result.stderr) console.log(`STDERR: ${result.stderr.substring(0, 200)}${result.stderr.length > 200 ? '...' : ''}`);

        resolve(result);
      });

      // Handle process errors
      ps.on('error', (error) => {
        clearTimeout(timeoutId);
        
        if (error.code === 'ENOENT') {
          reject(new Error('PowerShell not found. Please ensure PowerShell is installed and in PATH.'));
        } else {
          reject(new Error(`Process error: ${error.message}`));
        }
      });
    });
  }

  validateCommand(command) {
    // Basic command validation
    if (!command || typeof command !== 'string') {
      return { valid: false, error: 'Command must be a non-empty string' };
    }

    // Remove potentially dangerous commands
    const dangerousPatterns = [
      /rm\s+-rf\s+[\/\\]/i,  // Dangerous rm commands
      /del\s+[\/\\]/i,       // Dangerous del commands  
      /format\s+/i,          // Format commands
      /shutdown\s+/i,        // Shutdown commands
      /reboot\s+/i,          // Reboot commands
      /restart\s+/i          // Restart commands
    ];

    for (const pattern of dangerousPatterns) {
      if (pattern.test(command)) {
        return { valid: false, error: 'Command contains potentially dangerous operations' };
      }
    }

    return { valid: true };
  }

  setCwd(newCwd) {
    this.cwd = newCwd;
    console.log(`Working directory changed to: ${newCwd}`);
  }
}

module.exports = { PowerShellExecutor };