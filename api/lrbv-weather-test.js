// Read-only LRBV weather proxy for the test page. No credentials or DB writes.
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ok:false});
  async function report(kind, timeKey, rawKey) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6500);
    try {
      const r = await fetch('https://aviationweather.gov/api/data/'+kind+'?ids=LRBV&format=json', {
        headers:{'Accept':'application/json','User-Agent':'CTR-Brasov-LRBV/1.0'},
        signal:controller.signal
      });
      if (r.status === 204) return {data:null,error:'Raport indisponibil'};
      if (!r.ok) return {data:null,error:'AWC HTTP '+r.status};
      const data = await r.json();
      const time = x => typeof x[timeKey] === 'number' ? x[timeKey]*1000 : Date.parse(String(x[timeKey]||'').replace(' ','T'));
      const latest = (Array.isArray(data)?data:[]).filter(x=>x.icaoId==='LRBV'&&typeof x[rawKey]==='string'&&Number.isFinite(time(x))).sort((a,b)=>time(b)-time(a))[0];
      return latest ? {data:{...latest,reportTimestamp:time(latest)},error:null} : {data:null,error:'Raport LRBV indisponibil'};
    } catch (e) { return {data:null,error:'Sursa AWC indisponibilă'}; }
    finally { clearTimeout(timeout); }
  }
  const [metar,taf] = await Promise.all([report('metar','obsTime','rawOb'),report('taf','issueTime','rawTAF')]);
  res.setHeader('Cache-Control',metar.data&&taf.data?'public, s-maxage=300':'public, s-maxage=60');
  return res.status(200).json({ok:!!(metar.data||taf.data), station:'LRBV', fetchedAt:Date.now(), metar:metar.data, taf:taf.data, errors:{metar:metar.error,taf:taf.error},source:'NOAA/NWS Aviation Weather Center'});
}
