import {analyse} from './io.mjs'
self.onmessage=({data})=>{
  try {self.postMessage({result:analyse(data)})}
  catch(e){self.postMessage({error:e.message})}
}
