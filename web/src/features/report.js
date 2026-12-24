// Signaler une erreur : le texte part vers l'adresse de contact, ou est copie.
import { sourcesOf } from '../body/sex.js';
import { app, state } from '../core/app.js';
import { $ } from '../core/dom.js';
import { label } from '../core/text.js';
import { toast } from '../core/toast.js';
import { inStudio } from '../body/modes.js';

function report() {
  const subject = inStudio() ? app.studio.subject()
    : state.concept ? `${label(state.concept)} (${state.concept.en}, ${state.concept.id}) — ${sourcesOf(app.meta.parts, state.concept.els)}` : 'Corps entier';
  const contact = app.account?.config.contact;
  $('report-text').value = `Structure : ${subject}\nRemarque : `;
  $('report-note').textContent = contact ? `Le message s’ouvrira dans votre messagerie, à l’adresse ${contact}.`
    : 'Aucune adresse de contact n’est encore configurée : le texte sera copié, à transmettre à la personne qui vous a fourni l’application.';
  $('report-send').textContent = contact ? 'Envoyer' : 'Copier le texte';
  $('report-send').onclick = async () => {
    const text = $('report-text').value;
    if (contact) location.href = `mailto:${contact}?subject=${encodeURIComponent('Anatomia MD : erreur à vérifier')}&body=${encodeURIComponent(text)}`;
    else {
      try { await navigator.clipboard.writeText(text); toast('Texte copié.'); } catch { return toast('Copie impossible : sélectionnez le texte à la main.'); }
    }
    $('report-dialog').close();
  };
  $('report-close').onclick = () => $('report-dialog').close();
  $('report-dialog').showModal();
}

export function bindReport() {
  for (const b of document.querySelectorAll('.report')) b.onclick = report;
}
