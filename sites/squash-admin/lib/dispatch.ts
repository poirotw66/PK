import { z } from "zod";
import { database, HttpError } from "./auth";
import { dispatchPayload, publicationRow } from "./publication";
import type { Tournament } from "./schedule/schema";
import type { PublicationPayload } from "./publication-model";
import { dispatchQueues, planDispatch } from "./dispatch-model";

export async function publishedDispatchQueues() {
    const published = await publicationRow();
    if (!published || published.ack_sequence !== published.sequence)
        throw new HttpError(503, "公開候場順序尚未同步。");
    const publication = JSON.parse(published.payload) as PublicationPayload;
    return { sequence: published.sequence, court_queues: dispatchQueues(publication.schedule, publication.live.queues) };
}
export async function saveDispatch(input: unknown, actor: string) {
    const value=z.object({revision:z.string().min(1).max(100),sequence:z.number().int().nonnegative(),match_id:z.string().min(1).max(100),court_id:z.string().min(1).max(100).nullable(),position:z.number().int().min(0).max(3).optional()}).strict().parse(input);
    const db=database(),main=await db.prepare("SELECT revision,payload FROM tournament WHERE id=1").first<{revision:string;payload:string}>(),published=await publicationRow();
    if(!main||!published||main.revision!==value.revision||published.sequence!==value.sequence)throw new HttpError(409,"賽程已更新，請重新整理派場資料。");
    const state=JSON.parse(main.payload) as Tournament,publication=JSON.parse(published.payload) as PublicationPayload;
    if(value.court_id&&publication.live.courts[value.court_id]?.match_id&&publication.live.courts[value.court_id].match_id!==value.match_id)throw new HttpError(409,"此場地尚有未結案的舊開賽紀錄，請先登錄該場成績。");
    const before=publication.live.queues??{};
    try{publication.live.queues=planDispatch(state,before,value.match_id,value.court_id,value.position);}catch(error){throw new HttpError(409,error instanceof Error?error.message:"無法派場。");}
    if(JSON.stringify(before)===JSON.stringify(publication.live.queues))return;
    const revision=crypto.randomUUID(),id=crypto.randomUUID(),next=published.sequence+1;
    const now=new Date().toISOString(),changes=JSON.stringify([{kind:"dispatch",match_id:value.match_id,before,after:publication.live.queues}]);
    const outgoing=dispatchPayload(publication,{sequence:next,schedule_revision:published.schedule_revision,published_at:published.published_at,live_updated_at:now},now);
    const result=await db.batch([
        db.prepare("UPDATE tournament SET revision=? WHERE id=1 AND revision=? AND EXISTS(SELECT 1 FROM public_state WHERE id=1 AND sequence=?)").bind(revision,main.revision,published.sequence),
        db.prepare("UPDATE public_state SET sequence=?,dispatch_id=?,payload=?,live_updated_at=?,last_error=NULL WHERE id=1 AND sequence=? AND EXISTS(SELECT 1 FROM tournament WHERE id=1 AND revision=?)").bind(next,id,JSON.stringify(publication),now,published.sequence,revision),
        db.prepare("INSERT INTO revisions(id,parent,actor,reason,created,payload,changes) SELECT ?,?,?,?,?,?,? FROM public_state WHERE id=1 AND dispatch_id=?").bind(revision,main.revision,actor,"Court queue assignment",Date.now(),main.payload,changes,id),
        db.prepare("INSERT INTO public_outbox(id,sequence,payload,actor,action,created,delivered) SELECT ?,?,?,?,'dispatch',?,0 FROM public_state WHERE id=1 AND dispatch_id=?").bind(id,next,outgoing,actor,Date.now(),id),
    ]);
    if(result[0].meta.changes!==1)throw new HttpError(409,"另一位管理員剛修改派場，請重新整理後重試。");
}
