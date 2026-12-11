const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const http = require('node:http')
const { spawn, execFileSync } = require('node:child_process')

test(
  'development StrictMode audio advances, produces samples, pauses and releases its graph',
  { timeout: 45000 },
  async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-strict-audio-'))
    let server
    try {
      const audioPath = path.join(directory, 'audio.mp3')
      execFileSync(path.resolve('engine-baseline/ffmpeg.exe'), [
        '-y',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=20',
        '-c:a',
        'libmp3lame',
        audioPath,
      ])
      const audio = await fs.readFile(audioPath)
      server = http.createServer((req, res) => {
        if (new URL(req.url, 'http://localhost').searchParams.get('path') !== 'audio.mp3') {
          res.writeHead(404).end()
          return
        }
        const start = Number((req.headers.range || '').match(/bytes=(\d+)/)?.[1] || 0)
        res.writeHead(req.headers.range ? 206 : 200, {
          'Content-Type': 'audio/mpeg',
          'Access-Control-Allow-Origin': '*',
          'Accept-Ranges': 'bytes',
          'Content-Length': audio.length - start,
          ...(req.headers.range
            ? { 'Content-Range': `bytes ${start}-${audio.length - 1}/${audio.length}` }
            : {}),
        })
        res.end(audio.subarray(start))
      })
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
      require('esbuild').buildSync({
        entryPoints: [path.join(__dirname, 'fixtures/floatingPlayer.jsx')],
        bundle: true,
        outfile: path.join(directory, 'renderer.js'),
        define: {
          'process.env.NODE_ENV': '"development"',
          __MEDIA_PORT__: String(server.address().port),
        },
      })
      await fs.writeFile(
        path.join(directory, 'index.html'),
        '<div id="root"></div><script src="renderer.js"></script>',
      )
      await fs.writeFile(
        path.join(directory, 'electron.cjs'),
        `
      const {app,BrowserWindow}=require('electron'),assert=require('node:assert/strict'),path=require('node:path');
      app.disableHardwareAcceleration();app.setPath('userData',path.join(__dirname,'profile'));
      app.whenReady().then(async()=>{
        const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,backgroundThrottling:false}});
        const js=s=>win.webContents.executeJavaScript(s),delay=ms=>new Promise(r=>setTimeout(r,ms));
        const wait=async s=>{for(let i=0;i<150;i++){if(await js(s))return;await delay(40)}throw Error('Timed out: '+s)};
        const warnings=[];
        win.webContents.on('console-message',(_e,level,message)=>{if(message.includes('[Visualizer]'))warnings.push(message)});
        await win.loadFile(path.join(__dirname,'index.html'));
        await js('window.audioGraphs=[];window.originalAnalyser=AudioContext.prototype.createAnalyser;AudioContext.prototype.createAnalyser=function(){const analyser=window.originalAnalyser.call(this);window.audioGraphs.push({context:this,analyser});return analyser};window.fixture.openAudio()');
        await wait('document.querySelector("audio")?.readyState>=2');
        await js('document.querySelector(".play-btn").click()');
        await wait('document.querySelector("audio").currentTime>1');
        await wait('document.querySelector(".time-display").textContent.split(" / ")[0]!=="0:00"');
        assert.equal(await js('window.audioGraphs.length'),1,'Effect replay must reuse the audio graph');
        assert.equal(await js('window.audioGraphs[0].context.state'),'running');
        await wait('(()=>{const a=window.audioGraphs[0].analyser,b=new Uint8Array(a.frequencyBinCount);a.getByteFrequencyData(b);return b.some(value=>value>0)})()');
        await js('document.querySelector("audio").pause()');
        const paused=await js('document.querySelector("audio").currentTime');await delay(200);
        assert.equal(await js('document.querySelector("audio").currentTime'),paused);
        await js('document.querySelector(".play-btn").click()');await wait('document.querySelector("audio").currentTime>'+String(paused+.2));
        await js('window.fixture.stop()');await wait('!document.querySelector("audio")');
        await wait('window.audioGraphs.every(graph=>graph.context.state==="closed")');
        assert.equal(await js('(async()=> (await window.__cortexMediaDiagnostics()).renderer.audioContexts)()'),0);
        // A fresh player must also survive StrictMode replay after a real close.
        await js('window.fixture.openAudio()');await wait('document.querySelector("audio")?.readyState>=2');
        await js('document.querySelector(".play-btn").click()');await wait('document.querySelector("audio").currentTime>.5');
        assert.equal(await js('window.audioGraphs.length'),2);
        await js('window.fixture.stop()');await wait('window.audioGraphs.every(graph=>graph.context.state==="closed")');
        assert.deepEqual(warnings,[]);
        console.log('STRICT_AUDIO_OK');win.destroy();app.quit();
      }).catch(error=>{console.error(error);app.exit(1)});
    `,
      )
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      const result = await new Promise((resolve, reject) => {
        const child = spawn(require('electron'), [path.join(directory, 'electron.cjs')], {
          env,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
        let output = ''
        child.stdout.on('data', data => {
          output += data
        })
        child.stderr.on('data', data => {
          output += data
        })
        const timer = setTimeout(() => child.kill(), 35000)
        child.once('error', error => {
          clearTimeout(timer)
          reject(error)
        })
        child.once('close', code => {
          clearTimeout(timer)
          resolve({ code, output })
        })
      })
      assert.equal(result.code, 0, result.output)
      assert.match(result.output, /STRICT_AUDIO_OK/)
    } finally {
      if (server) await new Promise(resolve => server.close(resolve))
      await fs.rm(directory, { recursive: true, force: true })
    }
  },
)
