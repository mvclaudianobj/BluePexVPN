// 0.2.0: execução do OpenVPN no Windows pelo serviço interativo (OpenVPNServiceInteractive).
//
// Sem privilégio de administrador o openvpn.exe não consegue criar rotas nem configurar o
// adaptador ("não pega gateway"). O serviço interativo, instalado junto com o OpenVPN, inicia o
// openvpn.exe como o próprio usuário e executa por ele as operações privilegiadas (rotas, IP, DNS),
// desfazendo-as quando o processo termina.
//
// Protocolo (src/openvpnserv/interactive.c):
//   cliente -> \\.\pipe\openvpn\service : UTF-16LE "workdir\0opções\0stdin\0"
//   serviço -> cliente: "0x00000000\n0x<pid>\nProcess ID" ou "0x<erro>\n<função>\n<mensagem>"
//   Saída padrão do openvpn vai para NUL: a saída é lida do arquivo de --log.
//
// O objeto devolvido imita o ChildProcess usado no main.js (pid, killed, stdout/stderr com
// evento 'data', stdin.write, kill(), eventos 'error' e 'close'). Se o serviço não estiver
// disponível, cai para a execução direta do openvpn.exe com os mesmos eventos.

const net = require('net');
const fs = require('fs');
const { EventEmitter } = require('events');
const { spawn, execFile } = require('child_process');

const SERVICE_PIPE = '\\\\.\\pipe\\openvpn\\service';
const LOG_POLL_MS = 250;
const ALIVE_POLL_MS = 1000;
const GRACEFUL_STOP_MS = 3000;

// Aspas no padrão do CommandLineToArgvW (usado pelo serviço e pelo openvpn.exe).
function quoteWindowsArg(arg) {
  const value = String(arg);
  if (value.length > 0 && !/[\s"]/.test(value)) return value;
  let result = '"';
  let backslashes = 0;
  for (const ch of value) {
    if (ch === '\\') {
      backslashes += 1;
      continue;
    }
    if (ch === '"') {
      result += '\\'.repeat(backslashes * 2 + 1) + '"';
    } else {
      result += '\\'.repeat(backslashes) + ch;
    }
    backslashes = 0;
  }
  return result + '\\'.repeat(backslashes * 2) + '"';
}

function parseServiceMessage(text) {
  const [codeLine = '', second = '', ...rest] = String(text).replace(/\0+$/, '').split('\n');
  const code = parseInt(codeLine, 16);
  return { code: Number.isNaN(code) ? -1 : code, second: second.trim(), message: rest.join('\n').trim() };
}

function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: existe, mas sem permissão para sinalizar.
    return error.code === 'EPERM';
  }
}

function getFreeLocalPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/**
 * Inicia o OpenVPN pelo serviço interativo.
 * @param {object} params
 * @param {string} params.openvpnPath  caminho do openvpn.exe (usado só no fallback direto)
 * @param {string[]} params.args       argumentos do openvpn (sem --log)
 * @param {string} params.workdir      diretório de trabalho (pasta do perfil)
 * @param {string} params.logPath      arquivo de log a ser criado pelo openvpn
 * @param {string} params.managementPasswordPath arquivo para a senha do management
 * @param {function} params.writeSecretFile grava arquivo com permissão restrita
 * @param {function} [params.log]      logger(event, data, level)
 */
function spawnOpenVpnViaService(params) {
  const { openvpnPath, args, workdir, logPath, managementPasswordPath, writeSecretFile } = params;
  const log = typeof params.log === 'function' ? params.log : () => {};

  const proc = new EventEmitter();
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.stdin = {
    write() {
      log('ISERVICE_STDIN_UNSUPPORTED', {}, 'WARN');
      return false;
    }
  };
  proc.pid = undefined;
  proc.killed = false;
  proc.mode = 'interactive_service';

  let pipe = null;
  let directChild = null;
  let logOffset = 0;
  let logTimer = null;
  let aliveTimer = null;
  let closed = false;
  let exitCode = null;
  let managementPort = null;
  let managementPassword = null;
  let pendingKillSignal = null;

  const cleanupFiles = () => {
    try { fs.unlinkSync(managementPasswordPath); } catch (_) {}
  };

  const readLogChunk = () => {
    let fd;
    try {
      fd = fs.openSync(logPath, 'r');
      const { size } = fs.fstatSync(fd);
      if (size < logOffset) logOffset = 0; // arquivo recriado
      if (size > logOffset) {
        const buffer = Buffer.alloc(size - logOffset);
        const bytes = fs.readSync(fd, buffer, 0, buffer.length, logOffset);
        logOffset += bytes;
        if (bytes > 0) proc.stdout.emit('data', buffer.subarray(0, bytes));
      }
    } catch (_) {
      // Arquivo ainda não criado pelo openvpn.
    } finally {
      if (fd !== undefined) {
        try { fs.closeSync(fd); } catch (_) {}
      }
    }
  };

  const finish = (code) => {
    if (closed) return;
    closed = true;
    if (logTimer) clearInterval(logTimer);
    if (aliveTimer) clearInterval(aliveTimer);
    readLogChunk();
    if (pipe) {
      try { pipe.destroy(); } catch (_) {}
    }
    cleanupFiles();
    const finalCode = exitCode !== null ? exitCode : code;
    log('ISERVICE_PROCESS_EXITED', { pid: proc.pid, code: finalCode });
    proc.emit('exit', finalCode, null);
    proc.emit('close', finalCode, null);
  };

  const fallbackToDirect = (reason) => {
    log('ISERVICE_UNAVAILABLE_FALLBACK_DIRECT', { reason }, 'WARN');
    proc.mode = 'direct';
    try {
      directChild = spawn(openvpnPath, args, { cwd: workdir, windowsHide: true, shell: false });
    } catch (error) {
      proc.emit('error', error);
      finish(1);
      return;
    }
    proc.pid = directChild.pid;
    proc.stdin = directChild.stdin;
    if (pendingKillSignal) {
      const pending = pendingKillSignal;
      pendingKillSignal = null;
      try { directChild.kill(pending); } catch (_) {}
    }
    directChild.stdout.on('data', (d) => proc.stdout.emit('data', d));
    directChild.stderr.on('data', (d) => proc.stderr.emit('data', d));
    directChild.on('error', (e) => proc.emit('error', e));
    directChild.on('close', (code, signal) => {
      if (closed) return;
      closed = true;
      cleanupFiles();
      proc.emit('exit', code, signal);
      proc.emit('close', code, signal);
    });
  };

  const sendManagementSignal = () => new Promise((resolve) => {
    if (!managementPort) return resolve(false);
    const socket = net.connect(managementPort, '127.0.0.1');
    let done = false;
    const end = (ok) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch (_) {}
      resolve(ok);
    };
    socket.setTimeout(2000, () => end(false));
    socket.on('error', () => end(false));
    let buffer = '';
    let passwordSent = false;
    let signalSent = false;
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (!passwordSent && /ENTER PASSWORD:/i.test(buffer)) {
        passwordSent = true;
        buffer = '';
        socket.write(`${managementPassword}\n`);
      } else if (!signalSent && /SUCCESS: password is correct|INFO:OpenVPN Management Interface/i.test(buffer)) {
        signalSent = true;
        buffer = '';
        socket.write('signal SIGTERM\n');
      } else if (signalSent && /SUCCESS: signal SIGTERM/i.test(buffer)) {
        end(true);
      }
    });
  });

  proc.kill = (signal = 'SIGTERM') => {
    if (directChild) {
      proc.killed = true;
      try { return directChild.kill(signal); } catch (_) { return false; }
    }
    if (closed) return false;
    proc.killed = true;
    if (!proc.pid) {
      // Ainda aguardando o serviço devolver o PID: encerrar assim que ele chegar.
      pendingKillSignal = signal;
      return true;
    }
    const forceKill = () => {
      if (closed || !isPidAlive(proc.pid)) return;
      execFile('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { windowsHide: true }, (error) => {
        log('ISERVICE_FORCE_KILL', { pid: proc.pid, ok: !error, error: error?.message }, error ? 'WARN' : 'INFO');
      });
    };
    if (signal === 'SIGKILL') {
      forceKill();
      return true;
    }
    // SIGTERM pelo management: openvpn encerra limpo (explicit-exit-notify) e o serviço desfaz rotas.
    sendManagementSignal().then((ok) => {
      log('ISERVICE_GRACEFUL_STOP', { pid: proc.pid, management: ok });
      setTimeout(forceKill, ok ? GRACEFUL_STOP_MS : 0);
    });
    return true;
  };

  const start = async () => {
    try {
      managementPort = await getFreeLocalPort();
      managementPassword = require('crypto').randomBytes(18).toString('base64url');
      writeSecretFile(managementPasswordPath, `${managementPassword}\n`);
    } catch (error) {
      managementPort = null;
      log('ISERVICE_MANAGEMENT_SETUP_FAILED', { error: error.message }, 'WARN');
    }

    try { fs.unlinkSync(logPath); } catch (_) {}

    const fullArgs = [...args, '--log', logPath];
    if (managementPort) {
      fullArgs.push('--management', '127.0.0.1', String(managementPort), managementPasswordPath);
    }
    const options = fullArgs.map(quoteWindowsArg).join(' ');

    pipe = net.connect(SERVICE_PIPE);
    let started = false;

    pipe.on('connect', () => {
      const payload = Buffer.from(`${workdir}\0${options}\0\0`, 'utf16le');
      pipe.write(payload);
      log('ISERVICE_REQUEST_SENT', { workdir, logPath, managementPort });
    });

    pipe.on('data', (chunk) => {
      const message = parseServiceMessage(chunk.toString('utf16le'));
      if (!started) {
        started = true;
        if (message.code === 0) {
          proc.pid = parseInt(message.second, 16);
          log('ISERVICE_PROCESS_STARTED', { pid: proc.pid });
          proc.emit('spawn');
          if (pendingKillSignal) {
            const pending = pendingKillSignal;
            pendingKillSignal = null;
            proc.kill(pending);
          }
          logTimer = setInterval(readLogChunk, LOG_POLL_MS);
          aliveTimer = setInterval(() => {
            if (!isPidAlive(proc.pid)) finish(0);
          }, ALIVE_POLL_MS);
          return;
        }
        const text = message.message || message.second || 'erro desconhecido';
        log('ISERVICE_START_REJECTED', { code: message.code, error: text }, 'ERROR');
        proc.stderr.emit('data', Buffer.from(`Serviço interativo do OpenVPN recusou a conexão: ${text}\n`));
        proc.emit('error', new Error(`Serviço interativo do OpenVPN recusou a conexão: ${text}`));
        finish(1);
        return;
      }
      // Mensagem posterior: término com erro ("OpenVPN exited with error: exit code = N").
      const match = /exit code = (\d+)/i.exec(`${message.second} ${message.message}`);
      if (match) exitCode = Number(match[1]);
      log('ISERVICE_MESSAGE', { code: message.code, text: `${message.second} ${message.message}`.trim() }, 'WARN');
    });

    pipe.on('error', (error) => {
      if (!started) {
        started = true;
        fallbackToDirect(error.code || error.message);
        return;
      }
      // EPIPE/ECONNRESET: o serviço fecha o pipe quando o openvpn termina.
      if (error.code !== 'EPIPE' && error.code !== 'ECONNRESET') {
        log('ISERVICE_PIPE_ERROR', { error: error.message }, 'WARN');
      }
    });
  };

  start().catch((error) => {
    proc.emit('error', error);
    finish(1);
  });

  return proc;
}

module.exports = { spawnOpenVpnViaService, quoteWindowsArg, parseServiceMessage };
