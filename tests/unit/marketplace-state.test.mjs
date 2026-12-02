import test from 'node:test';
import assert from 'node:assert/strict';
import { readMarketplaceState, writeMarketplaceState, serviceDisplayName } from '../../src/utils/marketplaceState.js';
import { createMarketplaceArea, hasPendingMarketplaceArea } from '../../src/utils/marketplaceArea.js';
import { isExternalResource } from '../../src/utils/externalBusiness.js';
import { saveQuoteDraft, loadQuoteDraft, clearQuoteDraft } from '../../src/utils/quoteDraft.js';
test('shareable criteria restore town, services, filters and view without storing source tokens/results', () => {
  const encoded = writeMarketplaceState('?source=landing_map', { services:['hydraulika-naprawa-wycieku'], filters:{minRating:4,paymentType:'system'}, area:{center:{lat:49.4775,lng:20.032,label:'Nowy Targ'},radiusKm:40,location:{token:'private'},bbox:null}, viewMode:'list', verifiedOnly:true, proOnly:false, sortBy:'distance_near' });
  const restored = readMarketplaceState(encoded);
  assert.equal(restored.intent.city,'Nowy Targ'); assert.equal(restored.intent.radiusKm,40); assert.equal(restored.viewMode,'list'); assert.equal(restored.filters.minRating,4); assert.equal(restored.verifiedOnly,true);
  assert.equal(restored.intent.center.lat,49.478); assert.equal(encoded.toString().includes('private'),false);
  assert.equal(serviceDisplayName(restored.services[0]),'Naprawa wycieku');
});
test('restored map bounds are already applied, not an unpaid draft', () => {
  const restored=readMarketplaceState('?bbox=49.3,19.8,49.7,20.2&view=map&radius=20');
  assert.equal(hasPendingMarketplaceArea(createMarketplaceArea(restored.intent)),false);
  assert.equal(readMarketplaceState('?lat=99&lng=181&bbox=0,0,99,199').intent.center,undefined);
});
test('directories, articles and job ads are resources, never individual provider cards', () => {
  for(const listingType of ['directory','article','job_listing']) assert.equal(isExternalResource({listingType}),true);
  assert.equal(isExternalResource({listingType:'business'}),false);
});
test('quote draft belongs to one provider, expires and contains no auth credentials', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage');const values=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}});
  try {
    assert.equal(saveQuoteDraft('provider-a',{description:'Kran',budget:'200',preferredTime:'Jutro',token:'not-saved'}),true);
    assert.equal(loadQuoteDraft('provider-a').preferredTime,'Jutro');assert.equal(loadQuoteDraft('provider-b'),null);
    const saved=JSON.parse(values.get('helpfli_quote_draft_v1'));assert.equal(saved.token,undefined);saved.expiresAt=0;values.set('helpfli_quote_draft_v1',JSON.stringify(saved));assert.equal(loadQuoteDraft('provider-a'),null);
    clearQuoteDraft();assert.equal(values.size,0);
  } finally { if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage; }
});
test('disabled browser storage is reported without throwing or losing the typed form',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('Storage disabled');}});
 try{assert.equal(saveQuoteDraft('provider-a',{description:'Kran'}),false);assert.equal(loadQuoteDraft('provider-a'),null);}
 finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});
