import {motion,useReducedMotion} from 'motion/react'
import {motionTokens} from './lib/motion-tokens'

// A shared highlight travels between controls without moving their labels.
export function Liquid({group}:{group:string}){
 const reduce=useReducedMotion()
 return <motion.i aria-hidden="true" className="liquid" layoutId={reduce?undefined:group}
   transition={motionTokens.spring} style={{borderRadius:22}}/>
}
