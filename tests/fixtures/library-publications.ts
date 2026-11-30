import cat from './creative-studio-cat.json';
import type {LibraryRow} from '../../lib/library';
import type {PublicPage,PublicTypography} from '../../lib/creative-publication';
export const catRow=cat as LibraryRow;
const type=(text:string,he=false):PublicTypography=>({fontFamily:he?'Varela Round, Arial, sans-serif':'Nunito, Arial, sans-serif',fontPx:48,fontWeight:400,color:'#202020',lineHeight:1.2,letterSpacingPx:0,paddingPx:0,align:'start',direction:he?'rtl':'ltr',flows:[{box:{x:0,y:0,width:1,height:1},lines:[text]}]});
export const dynamicPage:PublicPage={kind:'creative-publication-v1',pageId:'dynamic-page',mode:'A',width:600,height:800,texts:[{box:{x:.1,y:.1,width:.8,height:.5},rotation:0,locales:{ru:type('Динамический текст'),en:type('Dynamic text'),he:type('טקסט דינמי',true)}}]};
const shared='/qa-shared.webp';
export const dynamicRow:LibraryRow={...catRow,id:'dynamic',slug:'qa-dynamic',exported_image_urls:{'ru-01':shared,'en-01':shared,'he-01':shared},media:{url:shared,mimeType:'image/webp'},cover_image_url:shared,slides:[{slide_number:1,layers:[dynamicPage],image_url:shared}]};
export const mixedRow:LibraryRow={...dynamicRow,id:'mixed',slug:'qa-mixed',content_type:'slideshow',exported_image_urls:{...dynamicRow.exported_image_urls as object,...Object.fromEntries((['ru','en','he'] as const).map(l=>[l+'-02',(catRow.exported_image_urls as Record<string,string>)[l+'-01']]))},slides:[...(dynamicRow.slides as object[]),{slide_number:2,layers:[{...(cat.slides[0].layers[0]),pageId:'mixed-b'}]}]};
