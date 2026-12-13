/** Finite public-turn playback. Restoring a project never starts a timer. */
export function createMeetingController({getProject,request,onProject,onState=()=>{},onError=()=>{},
  setTimer=setTimeout,clearTimer=clearTimeout,delayMs=3400}={}){
  let projectId=null,meetingId=null,generation=0,timer=null,pending=null,active=false,reason='restored',disposed=false;
  const snapshot=()=>({projectId,meetingId,active,reason});
  function emit(){onState(snapshot());}
  function invalidate(nextReason){
    generation++;if(timer!==null)clearTimer(timer);timer=null;active=false;reason=nextReason;
  }
  function current(){return getProject()?.teamMeetings?.find(item=>item.id===meetingId);}
  function eligible(){const view=getProject(),meeting=current();return !disposed&&active&&view?.id===projectId&&meeting?.status==='running'&&meeting.turns.length<3;}
  function schedule(){
    if(!eligible()){active=false;reason=current()?.status??'paused';emit();return;}
    const epoch=generation,id=projectId,meeting=meetingId;
    timer=setTimer(async()=>{
      timer=null;if(epoch!==generation||!eligible())return;
      const work=request({projectId:id,action:'advance-meeting',meetingId:meeting,expectedRevision:getProject().revision});
      pending=work;
      try{
        const value=await work;
        if(disposed||epoch!==generation||getProject()?.id!==id||!active)return;
        onProject(value);schedule();
      }catch(error){if(epoch===generation&&!disposed){invalidate('error');emit();onError(error);}}
      finally{if(pending===work)pending=null;}
    },delayMs);
  }
  return {
    get state(){return snapshot();},
    bind(id){if(id===projectId)return;invalidate('restored');projectId=id;meetingId=null;emit();},
    play(id){if(disposed)return;invalidate('playing');meetingId=id;active=true;emit();schedule();},
    pause(nextReason='paused'){invalidate(nextReason);emit();},
    async settled(){try{await pending;}catch{}},
    dispose(){invalidate('disposed');disposed=true;}
  };
}
