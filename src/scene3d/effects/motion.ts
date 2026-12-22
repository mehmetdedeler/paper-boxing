import {createTimeline, spring} from 'animejs'
import type {Effect, Face, Rival} from '../contract'

export const rebound = spring({stiffness:180,damping:14}).ease
export const sides = ['L','R'] as const
export const down = new WeakSet<Rival>()
export const clamp = (v:number)=>Math.min(1,Math.max(0,v))

type Key = [ms:number,value:number,ease?:string | ((t:number)=>number)]
export function motion<T extends Record<string,number>>(state:T) {
  const timeline=createTimeline({autoplay:false})
  function track(name:keyof T & string,...keys:Key[]){
    let time=0
    let from:number=state[name]
    for(const [end,to,ease='inOutSine'] of keys){
      timeline.add(state,{[name]:[from,to],duration:end-time,ease,composition:'none'},time)
      time=end
      from=to
    }
  }
  function play(frame:(age:number)=>void,cleanup=()=>{},mode:'once'|'loop'|'hold'='once'):Effect{
    let age=0, dead=false
    function destroy(){
      if(dead)return
      dead=true
      timeline.revert()
      cleanup()
    }
    return {destroy,update(dt){
      if(dead)return false
      age+=dt
      const end=timeline.duration
      timeline.seek(mode==='loop'?age%end:Math.min(age,end),true)
      if(age>=end && mode==='once'){destroy();return false}
      frame(age)
      return true
    }}
  }
  return {track,play}
}

const faces=new WeakMap<Rival,Map<object,[number,Face]>>()
export function expression(r:Rival,priority:number){
  const key={}
  const active=faces.get(r)??new Map<object,[number,Face]>()
  faces.set(r,active)
  return (face?:Face)=>{
    if(active.get(key)?.[1]===face)return
    if(face)active.set(key,[priority,face])
    else active.delete(key)
    let best=-1, next:Face='normal'
    for(const [rank,value] of active.values())if(rank>=best){best=rank;next=value}
    r.boxer.setFace(next)
  }
}
