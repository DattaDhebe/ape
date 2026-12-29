import assert from 'node:assert/strict';
import test from 'node:test';
import { wholeRead } from '../profiles/whole-read.mjs';

const path = 'docs/menu.txt';
const doc = 'Read the entire project file docs/menu.txt and return a JSON object.';

test('require a complete read in this project with a single approved spelling', () => {
  for (const request of [doc, doc.replace(path,'`' + path + '`'),
    'For the kitchen, read docs/menu.txt in full in this project. Write a notice.',
    'Lee por completo el archivo docs/menu.txt de este proyecto y dime el precio.',
    'Consulte l’intégralité du fichier docs/menu.txt du projet et indique le tarif.',
    'Please read the whole current text of docs/menu.txt in this project and choose a label.']) {
    assert.equal(wholeRead(request, [path,'extra.md']),path,request);
  }
  for (const name of ['docs/menu.txt/abc','docs/menu.txt.bak','docs/menu.txt–new',
    'menu.txt','../docs/menu.txt','DOCS/menu.txt','docs/menu.txt:old','docs/menu.txt/']) {
    assert.equal(wholeRead(doc.replace(path,name),[path]),null,name);
  }
});

test('an unsafe inventory, competing source or constraint leaves the request alone', () => {
  for (const list of [[],[path,path],['elsewhere.md'],[path,'keys/token.txt'],new Proxy([path],{})]) {
    assert.equal(wholeRead(doc,list),null);
  }
  for (const request of [
    doc.replace('entire ',''), doc.replace('project ',''), 'Do not ' + doc,
    'We might ' + doc, '“' + doc + '”', 'They said, ' + doc,
    doc + ' Only after I confirm.', doc + ' Do not start.', doc + ' Use the email attachment.',
    doc + ' Use the previous revision.', doc + ' Also read docs/prices.txt.',
    'Read the current project file docs/menu.txt and return a complete JSON object.',
    'Read the full project file docs/menu.txt only if approved and return the menu.',
    'Lee todo el archivo docs/menu.txt del proyecto y dime el precio solo si tienes permiso.',
    'Lis le fichier entier du projet docs/menu.txt puis attends mon accord. Donne le prix.',
    doc.replace('entire','first paragraph of the entire'),
    doc + ' Rename it.',doc + '\u202e', doc.replace(path,'docs/secret.txt'),
  ]) assert.equal(wholeRead(request,[path]),null,request);
});
