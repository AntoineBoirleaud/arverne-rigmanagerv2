/**
 * shared.js — Drilling Manager v4.0
 * Bibliothèque partagée — chargée par tous les modules
 * Référence visuelle : standards_v1_6.html
 * CDC : §5 (palette), §6 (composants), §7 (db helpers)
 *
 * UTILISATION dans chaque module HTML :
 *   1. CDN React / Supabase / ExcelJS / SheetJS
 *   2. <script> — initialiser SB (Supabase client)
 *   3. <script src="shared.js"></script>
 *   4. <script> — code métier du module
 *
 * NE PAS modifier ce fichier pour des besoins spécifiques à un module.
 * Toute modification ici impacte TOUS les modules en prod.
 */
'use strict';

// ================================================================
// REACT — destructuration globale
// Tous les modules utilisent h(), useState, useEffect, etc.
// ================================================================
const {
  createElement: h,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo
} = React;

// ================================================================
// PALETTE C — référence officielle standards_v1_0.html
// Surpasse CDC v4.8 §5.1 — ne jamais modifier localement
// ================================================================
const C = {
  bg:     '#060D1A',
  card:   '#0C1B35',
  card2:  '#0F2040',
  border: '#1B3B6F',
  cobalt: '#1B3B6F',
  acc:    '#2B5BA8',
  light:  '#4A7CC7',
  green:  '#1B9E6A',
  red:    '#C84040',
  orange: '#E8961E',
  txt:    '#E8EFF8',
  mut:    '#7B9EC8',
  dim:    '#091428',
  hdr:    '#1B3A6B',
  hdrL:   '#2B4B7A',
};

// ================================================================
// AUTH — getAuthSession() isolé
// Seul point d'entrée auth — remplacer ici pour Azure AD / SSO
// ================================================================
async function getAuthSession() {
  const { data: { session }, error } = await SB.auth.getSession();
  if (error || !session) {
    window.location.href = 'index.html';
    return null;
  }
  const { data: rows } = await SB
    .from('users')
    .select('*')
    .eq('id', session.user.id)
    .limit(1);
  const p = (rows && rows[0]) || {};
  return {
    session,
    user: {
      id:         session.user.id,
      email:      session.user.email,
      name:       p.name  || session.user.email,
      role:       p.role  || 'N3',
      rigIds:     p.rig_ids      || [],
      companyIds: p.company_ids  || [],
      projectIds: p.project_ids  || [],
      active:     p.active !== false
    }
  };
}

async function loadAdminConfig(key, companyId = null) {
  let q = SB.from('admin_config').select('value').eq('key', key);
  if (companyId) q = q.eq('company_id', companyId);
  else           q = q.is('company_id', null);
  const { data, error } = await q.limit(1);
  if (error || !data || !data[0]) return null;
  return data[0].value;
}

async function loadAuthorizedRigs(rigIds, role) {
  let q = SB.from('rigs')
    .select('id, name, status, company_id')
    .eq('status', 'active')
    .order('name');
  if (role !== 'N1' && rigIds.length > 0) q = q.in('id', rigIds);
  const { data, error } = await q;
  if (error) { console.error('[loadAuthorizedRigs]', error); return []; }
  return data || [];
}

// ================================================================
// DB HELPERS — tous les appels Supabase passent par db.*
// Jamais SB.from() directement dans un composant React
// ================================================================
const db = {
  async list(table, filters, orderBy) {
    filters = filters || {};
    orderBy = orderBy || 'created_at';
    let q = SB.from(table).select('*').order(orderBy, { ascending: false });
    Object.entries(filters).forEach(function(kv) {
      const k = kv[0], v = kv[1];
      if (v !== null && v !== undefined && v !== '') q = q.eq(k, v);
    });
    return await q;
  },
  async upsert(table, record) {
    return await SB.from(table).upsert(record, { onConflict: 'id' }).select();
  },
  async remove(table, id) {
    return await SB.from(table).delete().eq('id', id);
  },
  async get(table, id) {
    const { data, error } = await SB.from(table).select('*').eq('id', id).limit(1);
    return { data: (data && data[0]) || null, error };
  }
};

// ================================================================
// SENDALERT — abstraction notification
// Post-bêta : brancher ici les alertes email via edge function
// ================================================================
function sendAlert(msg, type, showToastFn) {
  showToastFn && showToastFn(msg, type || 'info');
}

// ================================================================
// SHARED COMPONENTS
// ================================================================

// ── ToastContainer — pattern array (standards_v1_6) ──────────────
function ToastContainer(props) {
  const toasts = props.toasts || [];
  if (toasts.length === 0) return null;
  return h('div', {
    style: {
      position: 'fixed', bottom: 24, right: 24, zIndex: 9999,
      display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 380
    }
  },
    toasts.map(function(toast) {
      const bg = { ok: C.green, err: C.red, warn: C.orange, info: C.acc }[toast.type] || C.acc;
      return h('div', {
        key: toast.id,
        style: {
          background: bg, color: '#fff', padding: '10px 18px',
          borderRadius: 6, fontSize: 13, fontWeight: 500,
          boxShadow: '0 4px 20px rgba(0,0,0,.45)',
          animation: 'dmFadeIn .15s ease'
        }
      }, toast.message);
    })
  );
}

// ── Btn ───────────────────────────────────────────────────────────
function Btn(props) {
  const { children, onClick, v = 'pri', disabled = false, style: xStyle, title } = props;
  const base = {
    pri:   { background: C.acc,   color: '#fff',   border: 'none' },
    sec:   { background: 'transparent', color: C.light, border: '1px solid ' + C.border },
    ghost: { background: 'transparent', color: C.mut,   border: 'none' },
    dng:   { background: C.red,   color: '#fff',   border: 'none' },
    grn:   { background: C.green, color: '#fff',   border: 'none' },
  };
  return h('button', {
    onClick, disabled, title,
    style: Object.assign({
      padding: '6px 14px', borderRadius: 5, fontSize: 12, fontWeight: 500,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1,
      transition: 'opacity .15s, background .1s',
      whiteSpace: 'nowrap', lineHeight: '1.4'
    }, base[v] || base.pri, xStyle || {})
  }, children);
}

// ── Badge ─────────────────────────────────────────────────────────
function Badge(props) {
  const { label, color, bg } = props;
  return h('span', {
    style: {
      display: 'inline-block', padding: '2px 9px',
      borderRadius: 10, fontSize: 11, fontWeight: 600,
      background: bg || C.dim, color: color || C.mut,
      whiteSpace: 'nowrap'
    }
  }, label);
}

// ── Modal ─────────────────────────────────────────────────────────
function Modal(props) {
  const { title, onClose, children, width = 560 } = props;
  useEffect(() => {
    const handler = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);
  return h('div', {
    onClick: e => { if (e.target === e.currentTarget) onClose(); },
    style: {
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.65)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 16
    }
  },
    h('div', {
      style: {
        background: C.card, border: '1px solid ' + C.border, borderRadius: 8,
        width: '100%', maxWidth: width, maxHeight: '90vh',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 8px 40px rgba(0,0,0,.6)'
      }
    },
      h('div', {
        style: {
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '14px 18px', borderBottom: '1px solid ' + C.border, flexShrink: 0
        }
      },
        h('span', { style: { fontWeight: 600, fontSize: 14, color: C.txt } }, title),
        h('button', {
          onClick: onClose,
          style: { background: 'none', border: 'none', color: C.mut, fontSize: 20, cursor: 'pointer', lineHeight: 1, padding: '0 2px' }
        }, '×')
      ),
      h('div', { style: { padding: 18, overflowY: 'auto', flex: 1 } }, children)
    )
  );
}

// ── ConfirmModal ──────────────────────────────────────────────────
function ConfirmModal(props) {
  const { message, onConfirm, onCancel, labelConfirm = 'Supprimer' } = props;
  return h(Modal, { title: 'Confirmation', onClose: onCancel, width: 420 },
    h('p', { style: { color: C.txt, marginBottom: 24, lineHeight: 1.6, fontSize: 13 } }, message),
    h('div', { style: { display: 'flex', gap: 8, justifyContent: 'flex-end' } },
      h(Btn, { v: 'sec', onClick: onCancel }, 'Annuler'),
      h(Btn, { v: 'dng', onClick: onConfirm }, labelConfirm)
    )
  );
}

// ── Empty ─────────────────────────────────────────────────────────
function Empty(props) {
  const { icon = '📭', message = 'Aucune donnée' } = props;
  return h('div', {
    style: {
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '64px 20px', gap: 14,
      color: C.mut, textAlign: 'center'
    }
  },
    h('span', { style: { fontSize: 40, lineHeight: 1 } }, icon),
    h('span', { style: { fontSize: 13 } }, message)
  );
}

// ── Loader ────────────────────────────────────────────────────────
function Loader(props) {
  const { message = 'Chargement...' } = props;
  return h('div', {
    style: {
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '64px 20px', gap: 14, color: C.mut
    }
  },
    h('div', {
      style: {
        width: 30, height: 30,
        border: '3px solid ' + C.border, borderTopColor: C.acc,
        borderRadius: '50%', animation: 'dmSpin .7s linear infinite'
      }
    }),
    h('span', { style: { fontSize: 13 } }, message)
  );
}

// ── Sidebar ───────────────────────────────────────────────────────
const NAV_LINKS = [
  { href: 'index.html',     label: 'Portail',        icon: '⬡',  roles: ['N1','N2','N3'] },
  { href: 'admin.html',     label: 'Administration', icon: '⚙',  roles: ['N1']           },
  { href: 'rh.html',        label: 'RH & Planning',  icon: '👥', roles: ['N1','N2','N3'] },
  { href: 'achats.html',    label: 'Achats',         icon: '🛒', roles: ['N1','N2']      },
  { href: 'punchlist.html', label: 'Punch List',     icon: '✔',  roles: ['N1','N2','N3'] },
  { href: 'hse.html',       label: 'HSE',            icon: '🦺', roles: ['N1','N2','N3'] },
  { href: 'materiel.html',  label: 'Matériel',       icon: '🔧', roles: ['N1','N2']      },
  { href: 'ddr.html',       label: 'DDR',            icon: '📋', roles: ['N1','N2']      },
  { href: 'projet.html',    label: 'Projet',         icon: '📁', roles: ['N1','N2']      },
];

function Sidebar(props) {
  const { active, role } = props;
  const links = NAV_LINKS.filter(l => l.roles.includes(role));
  return h('div', {
    style: {
      width: 220, minHeight: '100vh', background: '#0B1525',
      borderRight: '1px solid ' + C.border,
      flexShrink: 0, display: 'flex', flexDirection: 'column', paddingTop: 8
    }
  },
    links.map(link => {
      const isActive = active === link.href;
      return h('a', {
        key: link.href, href: link.href,
        style: {
          display: 'flex', alignItems: 'center', gap: 9,
          padding: '10px 16px', fontSize: 12,
          color:      isActive ? C.txt   : C.mut,
          fontWeight: isActive ? 600     : 400,
          background: isActive ? '#1B3A6B' : 'transparent',
          borderLeft: isActive ? '3px solid ' + C.light : '3px solid transparent',
          transition: 'background .1s', textDecoration: 'none'
        },
        onMouseEnter: e => { if (!isActive) e.currentTarget.style.background = C.dim; },
        onMouseLeave: e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }
      },
        h('span', { style: { width: 16, textAlign: 'center' } }, link.icon),
        h('span', null, link.label)
      );
    })
  );
}

// ── RigBar ────────────────────────────────────────────────────────
function RigBar(props) {
  const { rigs, selectedRigId, onSelect } = props;
  if (!rigs || rigs.length === 0) return null;
  return h('div', {
    style: {
      display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
      padding: '8px 16px', background: C.card2,
      borderBottom: '1px solid ' + C.border
    }
  },
    h('span', { style: { color: C.mut, fontSize: 11, marginRight: 4, whiteSpace: 'nowrap' } }, 'Rig :'),
    rigs.map(rig => {
      const isSel = selectedRigId === rig.id;
      return h('button', {
        key: rig.id, onClick: () => onSelect(rig.id),
        style: {
          padding: '3px 12px', borderRadius: 12, fontSize: 11, fontWeight: 500,
          border:     '1px solid ' + (isSel ? C.acc : C.border),
          background:  isSel ? C.acc : 'transparent',
          color:       isSel ? '#fff' : C.mut,
          cursor: 'pointer', transition: 'all .1s'
        }
      }, rig.name);
    })
  );
}

// ── BtnXLS — export Excel thème Drilling Manager ──────────────────
// Note : référence MODULE_TITLE — défini dans chaque module
function BtnXLS(props) {
  const {
    data, columns, filename = 'export',
    label = 'Exporter Excel', disabled = false, showToastFn
  } = props;
  const [busy, setBusy] = useState(false);

  async function handleExport() {
    if (!data || data.length === 0) {
      sendAlert('Aucune donnée à exporter', 'warn', showToastFn);
      return;
    }
    setBusy(true);
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Drilling Manager'; wb.created = new Date();
      const ws = wb.addWorksheet('Données');
      ws.columns = columns.map(c => ({ header: c.label, key: c.key, width: c.width || 18 }));
      ws.getRow(1).height = 22;
      ws.getRow(1).eachCell(cell => {
        cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2B4B7A' } };
        cell.font   = { color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
        cell.border = { bottom: { style: 'thin', color: { argb: 'FF1B3B6F' } }, right: { style: 'thin', color: { argb: 'FF1B3B6F' } } };
        cell.alignment = { vertical: 'middle' };
      });
      data.forEach((row, idx) => {
        const r = ws.addRow(columns.map(c => row[c.key] != null ? row[c.key] : ''));
        r.eachCell(cell => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx % 2 === 0 ? 'FFFFFFFF' : 'FFEEF3FA' } };
          cell.border = { top: { style: 'thin', color: { argb: 'FFC0CEDE' } }, bottom: { style: 'thin', color: { argb: 'FFC0CEDE' } }, left: { style: 'thin', color: { argb: 'FFC0CEDE' } }, right: { style: 'thin', color: { argb: 'FFC0CEDE' } } };
          cell.font = { size: 10 };
        });
      });
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
      const wi = wb.addWorksheet('Instructions');
      wi.getCell('A1').value = 'Drilling Manager — Export ' + (typeof MODULE_TITLE !== 'undefined' ? MODULE_TITLE : '');
      wi.getCell('A1').font  = { bold: true, size: 13, color: { argb: 'FF2B4B7A' } };
      wi.getCell('A3').value = 'Généré le : ' + new Date().toLocaleDateString('fr-FR');
      wi.getCell('A4').value = 'Nombre de lignes : ' + data.length;
      wi.getCell('A5').value = 'Ce fichier est généré automatiquement par Drilling Manager.';
      wi.getCell('A5').font  = { italic: true, color: { argb: 'FF7B9EC8' } };
      wi.getColumn('A').width = 50;
      const buf  = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a   = document.createElement('a');
      a.href = url; a.download = filename + '_' + new Date().toISOString().slice(0, 10) + '.xlsx';
      a.click(); URL.revokeObjectURL(url);
      sendAlert('Export Excel généré', 'ok', showToastFn);
    } catch (err) {
      console.error('[BtnXLS]', err);
      sendAlert("Erreur lors de l'export", 'err', showToastFn);
    } finally { setBusy(false); }
  }

  return h(Btn, { v: 'sec', onClick: handleExport, disabled: disabled || busy },
    busy ? '⏳ Export...' : '📥 ' + label
  );
}

// ── DataTable — tableau standard §6.1 ────────────────────────────
function DataTable(props) {
  const {
    columns, data, onRowClick, keyField = 'id',
    loading = false, emptyMessage = 'Aucune donnée', extraToolbar
  } = props;
  const [search,  setSearch]  = useState('');
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [page,    setPage]    = useState(1);
  const [pgSize,  setPgSize]  = useState(25);

  useEffect(() => { setPage(1); }, [data]);

  const filtered = useMemo(() => {
    let rows = data || [];
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter(r => columns.some(c => String(r[c.key] != null ? r[c.key] : '').toLowerCase().includes(q)));
    }
    if (sortKey) {
      rows = [...rows].sort((a, b) => {
        const av = a[sortKey] != null ? a[sortKey] : '';
        const bv = b[sortKey] != null ? b[sortKey] : '';
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return rows;
  }, [data, search, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pgSize));
  const pageData   = filtered.slice((page - 1) * pgSize, page * pgSize);

  function toggleSort(key) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
    setPage(1);
  }

  if (loading) return h(Loader, null);

  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 0 } },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', flexWrap: 'wrap' } },
      h('input', {
        value: search, onChange: e => { setSearch(e.target.value); setPage(1); },
        placeholder: 'Recherche globale…',
        style: { padding: '5px 10px', background: C.card2, border: '1px solid ' + C.border, borderRadius: 5, color: C.txt, width: 240, fontSize: 12 }
      }),
      extraToolbar || null,
      h('span', { style: { color: C.mut, fontSize: 11, marginLeft: 'auto' } },
        filtered.length + ' résultat' + (filtered.length !== 1 ? 's' : ''))
    ),
    h('div', { style: { overflowX: 'auto', borderRadius: 6, border: '1px solid ' + C.border } },
      h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 12 } },
        h('thead', null, h('tr', null,
          columns.map(col => h('th', {
            key: col.key,
            onClick: col.sortable !== false ? () => toggleSort(col.key) : null,
            style: {
              background: '#2B4B7A', color: '#fff', fontWeight: 600, fontSize: 11,
              padding: '9px 10px', textAlign: 'left',
              cursor: col.sortable !== false ? 'pointer' : 'default',
              userSelect: 'none', whiteSpace: 'nowrap',
              borderRight: '1px solid ' + C.border + '40',
              minWidth: col.width ? col.width + 'px' : undefined
            }
          }, col.label,
            sortKey === col.key ? h('span', { style: { marginLeft: 4, opacity: 0.8 } }, sortDir === 'asc' ? '↑' : '↓') : null
          ))
        )),
        h('tbody', null,
          pageData.length === 0
            ? h('tr', null, h('td', { colSpan: columns.length, style: { padding: 40, textAlign: 'center', color: C.mut } }, emptyMessage))
            : pageData.map((row, idx) => h('tr', {
                key: row[keyField] || idx,
                onClick: () => onRowClick && onRowClick(row),
                style: {
                  background: idx % 2 === 0 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.02)',
                  cursor: onRowClick ? 'pointer' : 'default', transition: 'background .1s'
                },
                onMouseEnter: e => { e.currentTarget.style.background = C.acc + '22'; },
                onMouseLeave: e => { e.currentTarget.style.background = idx % 2 === 0 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.02)'; }
              },
              columns.map(col => h('td', {
                key: col.key,
                style: {
                  padding: '7px 10px', color: C.txt,
                  borderBottom: '1px solid ' + C.border + '30',
                  whiteSpace: col.wrap ? 'normal' : 'nowrap',
                  maxWidth: col.maxWidth ? col.maxWidth + 'px' : undefined,
                  overflow: 'hidden', textOverflow: 'ellipsis'
                }
              }, col.render ? col.render(row[col.key], row) : (row[col.key] != null ? String(row[col.key]) : '—')))
            ))
        )
      )
    ),
    totalPages > 1 && h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 0', justifyContent: 'flex-end' } },
      h(Btn, { v: 'ghost', onClick: () => setPage(p => Math.max(1, p - 1)), disabled: page === 1, style: { padding: '4px 10px' } }, '‹'),
      h('span', { style: { color: C.mut, fontSize: 11 } }, page + ' / ' + totalPages),
      h(Btn, { v: 'ghost', onClick: () => setPage(p => Math.min(totalPages, p + 1)), disabled: page === totalPages, style: { padding: '4px 10px' } }, '›'),
      h('select', {
        value: pgSize, onChange: e => { setPgSize(Number(e.target.value)); setPage(1); },
        style: { background: C.card2, border: '1px solid ' + C.border, color: C.mut, borderRadius: 4, padding: '3px 6px', fontSize: 11 }
      }, [25, 50, 100].map(n => h('option', { key: n, value: n }, n + ' / page')))
    )
  );
}

// ── Helpers formulaire — utilisés dans toutes les modales ─────────
const IS = {
  width: '100%', padding: '6px 10px', background: C.card2,
  border: '1px solid ' + C.border, borderRadius: 5,
  color: C.txt, fontSize: 12, outline: 'none'
};

function frow(label, required, el) {
  return h('div', { style: { marginBottom: 14 } },
    h('label', { style: { display: 'block', fontSize: 11, color: C.mut, marginBottom: 4, fontWeight: 500 } },
      label + (required ? ' *' : '')),
    el
  );
}

// ================================================================
// DASHBOARD COMPONENTS — KpiCard, ProgressBar, MiniTable, StatRing
// ================================================================
function KpiCard(props) {
  const { icon, label, value, sub, trend, trendUp, color } = props;
  const clr = color || C.acc;
  const trendColor = trendUp === true ? C.green : trendUp === false ? C.red : C.mut;
  return h('div', {
    style: {
      background: C.card, border: '1px solid ' + C.border,
      borderRadius: 10, padding: '18px 20px',
      display: 'flex', flexDirection: 'column', gap: 8,
      borderTop: '3px solid ' + clr, flex: 1, minWidth: 160
    }
  },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
      h('span', { style: { fontSize: 18 } }, icon),
      h('span', { style: { fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.mut } }, label)
    ),
    h('div', { style: { fontSize: 32, fontWeight: 700, color: C.txt, lineHeight: 1 } }, String(value)),
    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
      sub   && h('span', { style: { fontSize: 11, color: C.mut } }, sub),
      trend && h('span', { style: { fontSize: 11, color: trendColor, fontWeight: 600 } }, trend)
    )
  );
}

function ProgressBar(props) {
  const { label, value, max, unit, color } = props;
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const clr = color || (pct > 90 ? C.red : pct > 85 ? C.orange : C.green);
  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
      h('span', { style: { fontSize: 12, color: C.txt, fontWeight: 500 } }, label),
      h('span', { style: { fontSize: 12, color: clr, fontWeight: 700 } },
        pct + '% — ' + value.toLocaleString('fr') + ' / ' + max.toLocaleString('fr') + (unit ? ' ' + unit : ''))
    ),
    h('div', { style: { height: 8, background: C.dim, borderRadius: 4, overflow: 'hidden', border: '1px solid ' + C.border } },
      h('div', { style: { height: '100%', width: pct + '%', background: clr, borderRadius: 4, transition: 'width 0.4s ease' } })
    )
  );
}

function MiniTable(props) {
  const { title, columns, rows, onRowClick } = props;
  return h('div', { style: { background: C.card, border: '1px solid ' + C.border, borderRadius: 10, overflow: 'hidden', flex: 1 } },
    h('div', { style: { padding: '12px 16px', borderBottom: '1px solid ' + C.border, fontWeight: 700, fontSize: 12, color: C.txt, letterSpacing: '0.04em', textTransform: 'uppercase' } }, title),
    h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 12 } },
      h('thead', null, h('tr', null,
        columns.map(function(col) {
          return h('th', { key: col.key, style: { background: C.cobalt, color: '#BFD3F0', fontWeight: 600, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '7px 12px', textAlign: 'left' } }, col.label);
        })
      )),
      h('tbody', null,
        (rows || []).map(function(row, idx) {
          return h('tr', {
            key: idx,
            onClick: onRowClick ? function() { onRowClick(row); } : null,
            style: { background: idx % 2 === 0 ? C.card : C.card2, cursor: onRowClick ? 'pointer' : 'default', borderBottom: '1px solid ' + C.border + '20' }
          },
            columns.map(function(col) {
              const val = row[col.key];
              const content = col.render ? col.render(val, row) : h('span', { style: { color: C.txt } }, val != null ? String(val) : '—');
              return h('td', { key: col.key, style: { padding: '8px 12px', verticalAlign: 'middle' } }, content);
            })
          );
        })
      )
    )
  );
}

function StatRing(props) {
  const { value = 0, label, sub, color } = props;
  const clr = color || C.acc;
  const r = 42, stroke = 8, cx = 54, cy = 54;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - value / 100);
  return h('div', { style: { background: C.card, border: '1px solid ' + C.border, borderRadius: 10, padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, flex: 1 } },
    h('div', { style: { fontWeight: 700, fontSize: 12, color: C.txt, letterSpacing: '0.04em', textTransform: 'uppercase' } }, label),
    h('svg', { width: '108', height: '108', viewBox: '0 0 108 108', style: { overflow: 'visible' } },
      h('circle', { cx: String(cx), cy: String(cy), r: String(r), fill: 'none', stroke: C.dim, strokeWidth: String(stroke) }),
      h('circle', { cx: String(cx), cy: String(cy), r: String(r), fill: 'none', stroke: clr, strokeWidth: String(stroke), strokeLinecap: 'round', strokeDasharray: String(circumference), strokeDashoffset: String(offset), transform: 'rotate(-90 ' + cx + ' ' + cy + ')', style: { transition: 'stroke-dashoffset 0.5s ease' } }),
      h('text', { x: String(cx), y: String(cy - 4), textAnchor: 'middle', dominantBaseline: 'middle', fill: C.txt, fontSize: '20', fontWeight: '700', fontFamily: 'Segoe UI, sans-serif' }, value + '%'),
      h('text', { x: String(cx), y: String(cy + 16), textAnchor: 'middle', dominantBaseline: 'middle', fill: C.mut, fontSize: '10', fontFamily: 'Segoe UI, sans-serif' }, sub || '')
    )
  );
}

// ================================================================
// CSS ANIMATIONS — injectées automatiquement au chargement
// ================================================================
(function() {
  const s = document.createElement('style');
  s.textContent = [
    '@keyframes dmSpin   { to { transform: rotate(360deg); } }',
    '@keyframes dmFadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }'
  ].join('\n');
  document.head.appendChild(s);
})();
