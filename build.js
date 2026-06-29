const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bright: '\x1b[1m'
};

function log(text, color = 'white') {
  console.log(`${colors[color] || colors.white}${text}${colors.reset}`);
}

function logLine(color = 'cyan') {
  log('========================================', color);
}

function exec(cmd, options = {}) {
  return execSync(cmd, { 
    stdio: 'inherit', 
    encoding: 'utf8',
    cwd: __dirname,
    ...options 
  });
}

function execBuffered(cmd, options = {}) {
  return execSync(cmd, { 
    stdio: 'pipe', 
    encoding: 'utf8',
    cwd: __dirname,
    ...options 
  });
}

function checkNodeVersion() {
  try {
    const version = process.version;
    const major = parseInt(version.match(/^v(\d+)/)[1]);
    if (major < 18) {
      log(`⚠️  Node.js 版本过低 (${version})，建议升级到 v20+`, 'yellow');
      return false;
    }
    log(`   ✓ Node.js: ${version}`, 'green');
    return true;
  } catch (e) {
    log('❌ 未检测到 Node.js', 'red');
    return false;
  }
}

function checkNpm() {
  try {
    const version = execBuffered('npm --version').trim();
    log(`   ✓ npm: v${version}`, 'green');
    return true;
  } catch (e) {
    log('❌ 未检测到 npm', 'red');
    return false;
  }
}

function checkDependencies() {
  if (!fs.existsSync(path.join(__dirname, 'node_modules'))) {
    log('   ⚠️ node_modules 不存在，正在安装依赖...', 'yellow');
    try {
      exec('npm install');
      log('   ✓ 依赖安装完成', 'green');
      return true;
    } catch (e) {
      log('❌ 依赖安装失败', 'red');
      return false;
    }
  }
  log('   ✓ 依赖已存在', 'green');
  return true;
}

function cleanBuild() {
  log('');
  log('🧹 清理旧构建...', 'yellow');
  
  const dirs = ['release', 'dist'];
  for (const dir of dirs) {
    const fullPath = path.join(__dirname, dir);
    if (fs.existsSync(fullPath)) {
      try {
        fs.rmSync(fullPath, { recursive: true, force: true });
        log(`   ✓ 已清理 ${dir}/`, 'green');
      } catch (e) {
        log(`   ⚠️ 清理 ${dir}/ 失败: ${e.message}`, 'yellow');
      }
    }
  }
}

function buildApp() {
  log('');
  log('🔧 开始构建...', 'yellow');
  log('   步骤: TypeScript 检查 → Vite 构建 → Electron 打包', 'cyan');
  log('');
  
  try {
    exec('npm run build:win');
    return true;
  } catch (e) {
    log(`❌ 构建失败: ${e.message}`, 'red');
    return false;
  }
}

function showResults() {
  const releaseDir = path.join(__dirname, 'release');
  if (!fs.existsSync(releaseDir)) {
    log('❌ 未找到 release/ 目录', 'red');
    return false;
  }
  
  const files = fs.readdirSync(releaseDir).filter(f => f.endsWith('.exe'));
  if (files.length === 0) {
    log('❌ 未找到打包产物', 'red');
    return false;
  }
  
  log('');
  logLine('green');
  log('           ✅ 打包成功！                ', 'green');
  logLine('green');
  log('');
  log('📂 输出文件:', 'cyan');
  
  for (const file of files) {
    const filePath = path.join(releaseDir, file);
    const stats = fs.statSync(filePath);
    const size = stats.size > 1024 * 1024 
      ? `${(stats.size / (1024 * 1024)).toFixed(2)} MB`
      : `${(stats.size / 1024).toFixed(2)} KB`;
    log(`   • ${file} (${size})`, 'white');
  }
  
  log('');
  log(`📂 输出目录: ${releaseDir}`, 'cyan');
  return true;
}

function showMenu() {
  log('');
  logLine('cyan');
  log('      LoopFlow 一键打包工具 v1.1       ', 'cyan');
  logLine('cyan');
  log('');
  log('请选择打包模式:', 'white');
  log('  [1] 标准打包 (安装版 + 便携版)', 'white');
  log('  [2] 清理并重新打包 (完全重建)', 'white');
  log('  [3] 仅便携版 (Portable)', 'white');
  log('  [4] 退出', 'white');
  log('');
}

function main() {
  // 如果有命令行参数，直接处理
  const args = process.argv.slice(2);
  
  if (args.includes('--clean')) {
    cleanBuild();
  }
  
  if (args.includes('--portable-only')) {
    log('');
    log('🔧 开始构建便携版...', 'yellow');
    try {
      exec('npx electron-builder --win portable');
      showResults();
      return;
    } catch (e) {
      log('❌ 构建失败', 'red');
      process.exit(1);
    }
  }
  
  // 检查环境
  log('');
  log('🔍 检查环境...', 'yellow');
  if (!checkNodeVersion()) process.exit(1);
  if (!checkNpm()) process.exit(1);
  if (!checkDependencies()) process.exit(1);
  
  // 交互模式
  if (args.length === 0) {
    showMenu();
    
    const readline = require('readline').createInterface({
      input: process.stdin,
      output: process.stdout
    });
    
    readline.question('请输入选项 (1-4): ', (choice) => {
      readline.close();
      
      switch (choice.trim()) {
        case '1':
          buildApp();
          showResults();
          break;
        case '2':
          cleanBuild();
          buildApp();
          showResults();
          break;
        case '3':
          log('');
          log('🔧 构建便携版...', 'yellow');
          try {
            exec('npx electron-builder --win portable');
            showResults();
          } catch (e) {
            log('❌ 构建失败', 'red');
            process.exit(1);
          }
          break;
        case '4':
          log('已退出', 'white');
          process.exit(0);
        default:
          log('❌ 无效选项', 'red');
          process.exit(1);
      }
    });
  } else {
    // 直接构建
    buildApp();
    showResults();
  }
}

main();
