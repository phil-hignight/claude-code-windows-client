const WebSocket = require('ws');
const { ProtocolHandler, MessageType } = require('./protocol');
const { PowerShellExecutor } = require('./executor');

class WindowsClient {
  constructor(options) {
    this.serverUrl = options.serverUrl;
    this.apiKey = options.apiKey;
    this.cwd = options.cwd;
    this.ws = null;
    this.executor = new PowerShellExecutor({ cwd: this.cwd });
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 5000;
  }

  async start() {
    return this.connect();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      console.log(`Connecting to ${this.serverUrl}...`);
      
      this.ws = new WebSocket(this.serverUrl);

      this.ws.on('open', () => {
        console.log('Connected to server');
        this.reconnectAttempts = 0;
        this.authenticate();
        resolve();
      });

      this.ws.on('message', (data) => {
        this.handleMessage(data);
      });

      this.ws.on('close', (code, reason) => {
        console.log(`Connection closed: ${code} ${reason}`);
        this.handleDisconnect();
      });

      this.ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        if (this.ws.readyState === WebSocket.CONNECTING) {
          reject(error);
        }
      });
    });
  }

  authenticate() {
    const authMessage = ProtocolHandler.createAuthMessage(this.apiKey, this.cwd);
    this.send(authMessage);
    console.log('Authentication sent');
  }

  async handleMessage(data) {
    try {
      const message = ProtocolHandler.parseMessage(data.toString());
      
      switch (message.type) {
        case MessageType.EXECUTE:
          await this.handleExecuteCommand(message);
          break;
        case MessageType.ERROR:
          console.error('Server error:', message.message);
          break;
        default:
          console.warn('Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('Error handling message:', error);
    }
  }

  async handleExecuteCommand(message) {
    const { requestId, command } = message;
    
    try {
      // Validate command
      const validation = this.executor.validateCommand(command);
      if (!validation.valid) {
        const errorResult = ProtocolHandler.createCommandResultMessage(
          requestId,
          false,
          '',
          `Command validation failed: ${validation.error}`,
          1
        );
        this.send(errorResult);
        return;
      }

      // Execute command
      const result = await this.executor.execute(command);
      
      // Send result back to server
      const resultMessage = ProtocolHandler.createCommandResultMessage(
        requestId,
        result.success,
        result.stdout,
        result.stderr,
        result.exitCode
      );
      
      this.send(resultMessage);
      
    } catch (error) {
      console.error('Error executing command:', error);
      
      const errorResult = ProtocolHandler.createCommandResultMessage(
        requestId,
        false,
        '',
        error.message,
        1
      );
      
      this.send(errorResult);
    }
  }

  send(message) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(ProtocolHandler.serializeMessage(message));
    } else {
      console.error('Cannot send message: WebSocket not connected');
    }
  }

  handleDisconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts}) in ${this.reconnectDelay}ms...`);
      
      setTimeout(() => {
        this.connect().catch(error => {
          console.error('Reconnection failed:', error);
        });
      }, this.reconnectDelay);
    } else {
      console.error('Max reconnection attempts reached. Exiting.');
      process.exit(1);
    }
  }

  stop() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

module.exports = { WindowsClient };