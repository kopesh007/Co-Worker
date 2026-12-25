import {defineConfig,loadEnv} from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({mode})=>{
 const port=loadEnv(mode,process.cwd(),'').API_PORT||4174
 const proxy={'/api':{target:'http://127.0.0.1:'+port,timeout:0}}
 const deny=['.env','.env.*','*.{crt,pem}','**/.git/**','**/.data/**','**/.cache/**','**/test-results/**']
 const allowedHosts=['certified-gully-yoyo.ngrok-free.dev']
 return {plugins:[react()],server:{host:'127.0.0.1',port:5173,strictPort:true,allowedHosts,proxy,fs:{deny},watch:{ignored:deny}},preview:{proxy}}
})
