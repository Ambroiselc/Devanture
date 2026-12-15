"use client";
// 15/12 (demande de Broise) : une case sous chaque question de la fiche d'appel, pour noter sa réponse pendant l'appel.
// Les cases appartiennent au formulaire « Résultat de l'appel » (attribut form="resultat-appel") : « Enregistrer » envoie
// tout d'un coup, et app/appel-actions.ts en fait le compte rendu de l'appel (notes du prospect).
// Brouillon gardé dans le navigateur (localStorage) : un rechargement de la page pendant l'appel ne perd rien. Il est
// effacé quand l'appel est enregistré (retour sur la fiche avec ?info=note).
import { useEffect, useState } from "react";
import { FORMULAIRE_APPEL, PREFIXE_CR } from "@/lib/compte-rendu";

export function ReponseAppel({ prospectId, question, placeholder, lignes = 2 }: {
  prospectId: string; question: string; placeholder?: string; lignes?: number;
}) {
  const cle = `appel:${prospectId}:${question}`;
  const [valeur, setValeur] = useState("");
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get("info") === "note") {
        localStorage.removeItem(cle);
        return;
      }
      const v = localStorage.getItem(cle);
      if (v) setValeur(v);
    } catch { /* stockage indisponible : la case marche quand même */ }
  }, [cle]);
  return (
    <label className="block px-1">
      <span className="text-xs font-medium text-muted">Sa réponse : {question}</span>
      <textarea
        form={FORMULAIRE_APPEL}
        name={`${PREFIXE_CR}${question}`}
        rows={lignes}
        maxLength={600}
        value={valeur}
        placeholder={placeholder ?? "Note ce qu'il répond…"}
        onChange={(e) => {
          setValeur(e.target.value);
          try {
            if (e.target.value) localStorage.setItem(cle, e.target.value);
            else localStorage.removeItem(cle);
          } catch { /* rien */ }
        }}
        className="mt-1 w-full rounded-lg border border-dashed border-line bg-paper px-3 py-2 text-sm focus:border-shop focus:outline-none"
      />
    </label>
  );
}
