"use server";
// 2/12 (demande de Broise) : mettre une campagne en pause ou la reprendre depuis la page Campagnes.
// En pause : Valérie n'écrit plus, rien ne part, pas de relance ; pour « Bilans de compétences », Loïc ne la cherche pas exprès.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const UUID = /^[0-9a-f-]{36}$/i;

export async function basculerCampagne(formData: FormData) {
  if (!isSupabaseConfigured) redirect("/campagnes");
  const id = String(formData.get("id") ?? "");
  const vers = String(formData.get("vers") ?? "");
  if (!UUID.test(id) || !["en_cours", "en_pause"].includes(vers)) redirect("/campagnes?erreur=invalide");
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").update({ status: vers })
    .eq("id", id).in("status", ["en_cours", "en_pause"]);
  if (error) redirect("/campagnes?erreur=echec");
  revalidatePath("/", "layout");
  redirect("/campagnes");
}
