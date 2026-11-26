import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { useTheme } from '../theme/ThemeContext';
import type { Lead, SiteStatus } from '../types';
import { SITE_STATUS_META } from '../utils/format';
import { Pane } from './Pane';

interface MapViewProps {
  leads: Lead[];
  onSelectLead: (lead: Lead) => void;
}

export function MapView({ leads, onSelectLead }: MapViewProps) {
  const { theme } = useTheme();
  const [siteFilter, setSiteFilter] = useState<SiteStatus | 'all'>('all');
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const geoLeads = useMemo(() => {
    return leads.filter((l) => {
      if (l.lat === null || l.lng === null) return false;
      if (siteFilter !== 'all' && l.site_status !== siteFilter) return false;
      return true;
    });
  }, [leads, siteFilter]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [55.751244, 37.618423],
      zoom: 5,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds: L.LatLngTuple[] = [];

    for (const lead of geoLeads) {
      if (lead.lat === null || lead.lng === null) continue;
      const meta = SITE_STATUS_META[lead.site_status];
      const fill = theme.colors[meta.colorKey];
      const marker = L.circleMarker([lead.lat, lead.lng], {
        radius: 8,
        color: theme.colors.crust,
        weight: 2,
        fillColor: fill,
        fillOpacity: 0.92,
      });
      marker.bindTooltip(`${lead.name} ${meta.label}`, { direction: 'top' });
      marker.on('click', () => onSelectLead(lead));
      marker.addTo(group);
      bounds.push([lead.lat, lead.lng]);
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [geoLeads, onSelectLead, theme]);

  return (
    <Pane
      title={`map://leads — ${geoLeads.length}/${leads.length} pins`}
      active
      className="flex-1"
      actions={
        <div className="flex items-center gap-1 text-[10px]">
          <button
            onClick={() => setSiteFilter('all')}
            className={`px-2 py-0.5 rounded border ${
              siteFilter === 'all'
                ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                : 'bg-th-mantle text-th-subtext border-th-surface0'
            }`}
          >
            all
          </button>
          {(Object.keys(SITE_STATUS_META) as SiteStatus[]).map((st) => {
            const meta = SITE_STATUS_META[st];
            return (
              <button
                key={st}
                onClick={() => setSiteFilter(siteFilter === st ? 'all' : st)}
                className={`px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                  siteFilter === st
                    ? meta.badgeClass + ' font-bold'
                    : 'bg-th-mantle text-th-subtext border-th-surface0'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: theme.colors[meta.colorKey] }}
                />
                {meta.label}
              </button>
            );
          })}
        </div>
      }
      bodyClassName="flex flex-col overflow-hidden"
    >
      <div ref={mapElRef} className="flex-1 w-full h-full" />
    </Pane>
  );
}
