import { handle, json, readJson, assertSameOrigin, ApiError } from "@/lib/http";
import { requireOwner, makePasswordHash } from "@/lib/auth";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";
export const PATCH = handle(async (req:Request, ctx:{params:Promise<{id:string}>}) => {
  assertSameOrigin(req); await requireOwner(); const {id:raw}=await ctx.params; const id=Number(raw); if(!Number.isSafeInteger(id)||id<1) throw new ApiError(400,"Empleado inválido.");
  const b=await readJson(req,4000); const fields:string[]=[]; const values:any[]=[];
  if(typeof b.display_name==="string"){const n=b.display_name.trim(); if(n.length<2||n.length>60) throw new ApiError(400,"Nombre inválido."); values.push(n); fields.push(`display_name=$${values.length}`);}
  if(typeof b.active==="boolean"){values.push(b.active);fields.push(`active=$${values.length}`);}
  if(typeof b.password==="string" && b.password.length){if(b.password.length<10) throw new ApiError(400,"La contraseña debe tener al menos 10 caracteres.");values.push(makePasswordHash(b.password));fields.push(`password_hash=$${values.length}`);}
  if(!fields.length) throw new ApiError(400,"No hay cambios para guardar."); values.push(id);
  const rows=await q(`update staff_users set ${fields.join(",")}, updated_at=now() where id=$${values.length} and role='employee' returning id,username,display_name,role,active`,values);
  if(!rows[0]) throw new ApiError(404,"Empleado no encontrado."); return json({ok:true,user:rows[0]});
});
