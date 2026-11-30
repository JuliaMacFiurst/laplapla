import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect,vi} from 'vitest';
vi.mock('@/lib/fonts',()=>({resolveFontFamily:(value:string)=>value}));
vi.mock('@/lib/analytics/client',()=>({trackEvent:vi.fn()}));
vi.mock('@/components/SEO',()=>({default:(props:{image?:string;jsonLd?:object})=><span data-seo-image={props.image} data-jsonld={JSON.stringify(props.jsonLd)}/> }));
vi.mock('@/lib/server/supabase',()=>({createServerSupabaseClient:()=>({from:(table:string)=>({select:()=>({order:async()=>({data:table==='bedtime_stories'?[catRow,{...catRow,id:'draft',slug:'qa-draft',status:'draft',is_published:false}]:[],error:null}),in:async()=>({data:[],error:null})})})})}));
import {normalizeLibraryItem,loadLibraryItemBySlug,loadLibraryItems,buildLibrarySitemapEntries} from '@/lib/library';
import {resolveLibraryItemPageProps} from '@/pages/library/[slug]';
import LibraryExperience from '@/components/library/LibraryExperience';
import {catRow,dynamicRow,mixedRow} from './fixtures/library-publications';
const locales=['ru','en','he'] as const;
describe('actual Creative Studio image localization',()=>{
 it.each(locales)('uses %s export for catalog, detail and SEO and never overlays B text',locale=>{
  const item=normalizeLibraryItem(catRow,locale)!,expected=(catRow.exported_image_urls as Record<string,string>)[locale+'-01'];expect(item.mediaUrl).toBe(expected);expect(item.previewUrl).toBe(expected);expect(item.publicationPages?.[0].mode).toBe('B');
  for(const selectedItem of [undefined,item]){const html=renderToStaticMarkup(<LibraryExperience lang={locale} items={[item]} selectedItem={selectedItem}/>);expect(html).toContain(expected);if(locale!=='ru')expect(html).not.toContain((catRow.media as {url:string}).url);expect(html).not.toContain('sourceContent');}
  const detail=renderToStaticMarkup(<LibraryExperience lang={locale} items={[item]} selectedItem={item}/>);expect(detail).toContain(`data-seo-image="${expected}"`);expect(detail).toContain('&quot;contentUrl&quot;:&quot;'+expected);
 });
 it.each(locales)('uses localized legacy media in %s even when cover is shared',locale=>{const row={...catRow,slides:[],exported_image_urls:{},cover_image_url:'https://example.com/common-cover.webp',media:{url:'https://example.com/common.webp',...Object.fromEntries(locales.map(l=>[l,{url:`https://example.com/${l}.webp`}]))}};expect(normalizeLibraryItem(row,locale)?.mediaUrl).toBe(`https://example.com/${locale}.webp`);expect(normalizeLibraryItem(row,locale)?.previewUrl).toBe(`https://example.com/${locale}.webp`)});
 it.each(locales)('renders A background with exactly one locale text per hero, card and viewer in %s',locale=>{const item=normalizeLibraryItem(dynamicRow,locale)!,text=({ru:'Динамический текст',en:'Dynamic text',he:'טקסט דינמי'})[locale];const listing=renderToStaticMarkup(<LibraryExperience lang={locale} items={[item]}/>),detail=renderToStaticMarkup(<LibraryExperience lang={locale} items={[item]} selectedItem={item}/>);expect(listing.split(text)).toHaveLength(3);expect(detail.split(text)).toHaveLength(2);for(const other of locales.filter(l=>l!==locale))expect(listing).not.toContain(({ru:'Динамический текст',en:'Dynamic text',he:'טקסט דינמי'})[other]);});
 it.each(locales)('keeps mixed A/B page ordering and locale URLs in %s',locale=>{const item=normalizeLibraryItem(mixedRow,locale)!;expect(item.publicationPages?.map(p=>p.mode)).toEqual(['A','B']);expect(item.pageUrls).toEqual(['/qa-shared.webp',(catRow.exported_image_urls as Record<string,string>)[locale+'-01']]);});
 it.each(locales)('direct slug load uses the same reader and excludes draft in %s',async locale=>{const props=await resolveLibraryItemPageProps(catRow.slug,locale);expect(props?.item.mediaUrl).toBe((catRow.exported_image_urls as Record<string,string>)[locale+'-01']);expect(await loadLibraryItemBySlug('qa-draft',locale)).toBeNull();expect((await loadLibraryItems({locale})).map(item=>item.id)).toEqual([catRow.id])});
 it('preserves common legacy images/video and legacy slideshow while sitemap rejects draft',()=>{
  expect(normalizeLibraryItem({...catRow,slides:[],exported_image_urls:{}},'he')?.mediaUrl).toBe((catRow.media as {url:string}).url);
  expect(normalizeLibraryItem({...catRow,slides:[],content_type:'video'},'en')?.mediaUrl).toBe((catRow.media as {url:string}).url);
  expect(normalizeLibraryItem({...catRow,slides:[],content_type:'slideshow'},'en')?.pageUrls).toEqual([(catRow.exported_image_urls as Record<string,string>)['en-01']]);
  expect(buildLibrarySitemapEntries([catRow,{...catRow,status:'draft',is_published:false}])).toEqual([{path:'/library/'+catRow.slug,eligibleLangs:['ru','en','he']}]);
 });
});
