import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { UserPlan, PlannedSet } from '../../types';
import { calculateEffectiveWeight, getRestPausePeriod } from '../../lib/workoutUtils';

export function generatePlanPDF(editedPlan: UserPlan, activeExercises: string[]): void {
  const doc = new jsPDF('portrait');
  
  doc.setFontSize(18);
  doc.setTextColor(40, 40, 40);
  doc.text('HLM Strength Training Plan', 14, 22);

  doc.setFontSize(14);
  doc.text('Exercise Plan', 14, 32);

  const hasLightRP = activeExercises.some(ex => editedPlan.Light[ex]?.setStyle === 'rest-pause');

  const planRows = activeExercises.map(ex => {
    const meta = editedPlan.exerciseMetadata?.[ex];
    const isBarbell = meta?.equipment === 'barbell' || (!meta?.equipment && ex.toLowerCase().includes('barbell'));
    const isDumbbell = meta?.equipment === '2 dumbbell' || (!meta?.equipment && (ex.toLowerCase().includes('dumbbell') || /\bdb\b/i.test(ex)) && !ex.toLowerCase().includes('1 dumbbell'));

    const formatCell = (day: PlannedSet | undefined, isLight = false) => {
      if (!day) return '-';
      const isRP = isLight && day.setStyle === 'rest-pause';
      const base = isRP
        ? `RP ${day.reps} @ ${day.isBW ? 'BW' : day.weight}`
        : `${day.sets}x${day.reps} @ ${day.isBW ? 'BW' : day.weight}`;
      if (!day.isBW && day.weight !== undefined && day.weight !== null) {
        if (isBarbell) {
          const totalWeight = calculateEffectiveWeight(day.weight, 'barbell', false);
          return `${base}\nTotal: ${totalWeight} lbs`;
        }
        if (isDumbbell && Number(day.weight) > 0) {
          const totalWeight = calculateEffectiveWeight(day.weight, '2 dumbbell', false);
          return `${base}\nTotal: ${totalWeight} lbs`;
        }
      }
      return base;
    };
    
    const metadataStr = meta?.pushPull || meta?.muscleGroup ? `\n[${meta.pushPull || ''} ${meta.muscleGroup || ''}]`.trim() : '';

    return [
      ex + (metadataStr ? '\n' + metadataStr : ''),
      formatCell(editedPlan.Heavy[ex]),
      formatCell(editedPlan.Light[ex], true),
      formatCell(editedPlan.Medium[ex])
    ];
  });

  const heavyRest = editedPlan.dayMetadata?.Heavy?.restPeriod ?? 90;
  const lightRest = editedPlan.dayMetadata?.Light?.restPeriod ?? 90;
  const lightRpRest = getRestPausePeriod(editedPlan);
  const mediumRest = editedPlan.dayMetadata?.Medium?.restPeriod ?? 90;

  autoTable(doc, {
    startY: 38,
    head: [[
      'Exercise', 
      `Day 1 (Heavy)\nRest: ${heavyRest}s`, 
      hasLightRP
        ? `Day 2 (Light)\nRest: ${lightRest}s | RP: ${lightRpRest}s`
        : `Day 2 (Light)\nRest: ${lightRest}s`, 
      `Day 3 (Medium)\nRest: ${mediumRest}s`
    ]],
    body: planRows,
    theme: 'grid',
    headStyles: { fillColor: [40, 40, 40] },
    styles: { fontSize: 10, cellPadding: 4 },
    columnStyles: { 0: { fontStyle: 'bold' } }
  });

  // Volume totals
  const getVol = (set: PlannedSet | undefined, exercise: string, intensity: 'Heavy' | 'Light' | 'Medium') => {
    if (!set) return 0;
    const reps = parseInt(set.reps) || 0;
    const equipment = editedPlan.exerciseMetadata?.[exercise]?.equipment;
    const effWeight = calculateEffectiveWeight(set.weight, equipment, set.isBW);
    if (intensity === 'Light' && set.setStyle === 'rest-pause') {
      return reps * effWeight;
    }
    return set.sets * reps * effWeight;
  };

  const volumeData = Object.keys(editedPlan.exerciseMetadata || {}).reduce((acc, exercise) => {
    const meta = editedPlan.exerciseMetadata![exercise];
    if (meta.isInactive) return acc;
    if (meta.muscleGroup && meta.pushPull) {
      const key = `${meta.pushPull}-${meta.muscleGroup}`;
      if (!acc[key]) {
        acc[key] = {
          pushPull: meta.pushPull,
          muscleGroup: meta.muscleGroup,
          heavy: 0,
          light: 0,
          medium: 0,
          heavyVol: 0,
          lightVol: 0,
          mediumVol: 0,
        };
      }
      
      const lightTarget = editedPlan.Light[exercise];
      acc[key].heavy += editedPlan.Heavy[exercise]?.sets || 0;
      acc[key].light += lightTarget ? (lightTarget.setStyle === 'rest-pause' ? 1 : lightTarget.sets) : 0;
      acc[key].medium += editedPlan.Medium[exercise]?.sets || 0;

      acc[key].heavyVol += getVol(editedPlan.Heavy[exercise], exercise, 'Heavy');
      acc[key].lightVol += getVol(lightTarget, exercise, 'Light');
      acc[key].mediumVol += getVol(editedPlan.Medium[exercise], exercise, 'Medium');
    }
    return acc;
  }, {} as Record<string, { pushPull: string, muscleGroup: string, heavy: number, light: number, medium: number, heavyVol: number, lightVol: number, mediumVol: number }>);
  
  const sortedData = Object.values(volumeData)
    .sort((a, b) => {
      if (a.pushPull !== b.pushPull) return b.pushPull.localeCompare(a.pushPull);
      return a.muscleGroup.localeCompare(b.muscleGroup);
    })
    .map(d => ({ 
      ...d, 
      total: d.heavy + d.light + d.medium,
      totalVol: d.heavyVol + d.lightVol + d.mediumVol 
    }));

  if (sortedData.length > 0) {
    const totals = sortedData.reduce((acc, row) => {
      acc.heavy += row.heavy;
      acc.light += row.light;
      acc.medium += row.medium;
      acc.total += row.total;
      acc.heavyVol += row.heavyVol;
      acc.lightVol += row.lightVol;
      acc.mediumVol += row.mediumVol;
      acc.totalVol += row.totalVol;
      return acc;
    }, { heavy: 0, light: 0, medium: 0, total: 0, heavyVol: 0, lightVol: 0, mediumVol: 0, totalVol: 0 });

    const formatCellWithVol = (sets: number, vol: number) => {
      if (sets === 0) return '0';
      return `${sets} sets${vol > 0 ? `\n(${vol.toLocaleString()})` : ''}`;
    };

    const groups = sortedData.reduce((acc, row) => {
      if (!acc[row.pushPull]) acc[row.pushPull] = [];
      acc[row.pushPull].push(row);
      return acc;
    }, {} as Record<string, typeof sortedData>);

    const volumeRows: any[] = [];
    Object.entries(groups).forEach(([groupName, rows]) => {
      const subtotal = rows.reduce((acc, row) => {
        acc.heavy += row.heavy;
        acc.light += row.light;
        acc.medium += row.medium;
        acc.total += row.total;
        acc.heavyVol += row.heavyVol;
        acc.lightVol += row.lightVol;
        acc.mediumVol += row.mediumVol;
        acc.totalVol += row.totalVol;
        return acc;
      }, { heavy: 0, light: 0, medium: 0, total: 0, heavyVol: 0, lightVol: 0, mediumVol: 0, totalVol: 0 });

      rows.forEach(row => {
        volumeRows.push([
          row.pushPull,
          row.muscleGroup,
          formatCellWithVol(row.heavy, row.heavyVol),
          formatCellWithVol(row.light, row.lightVol),
          formatCellWithVol(row.medium, row.mediumVol),
          formatCellWithVol(row.total, row.totalVol)
        ]);
      });

      volumeRows.push([
        `SUBTOTAL ${groupName.toUpperCase()}`,
        '',
        formatCellWithVol(subtotal.heavy, subtotal.heavyVol),
        formatCellWithVol(subtotal.light, subtotal.lightVol),
        formatCellWithVol(subtotal.medium, subtotal.mediumVol),
        formatCellWithVol(subtotal.total, subtotal.totalVol)
      ]);
    });

    volumeRows.push([
      'DAILY TOTALS',
      '',
      formatCellWithVol(totals.heavy, totals.heavyVol),
      formatCellWithVol(totals.light, totals.lightVol),
      formatCellWithVol(totals.medium, totals.mediumVol),
      formatCellWithVol(totals.total, totals.totalVol)
    ]);

    let finalY = (doc as any).lastAutoTable.finalY || 40;
    doc.setFontSize(14);
    doc.text('Weekly Set Volume by Push/Pull & Muscle Group', 14, finalY + 14);

    autoTable(doc, {
      startY: finalY + 20,
      head: [['Push or Pull', 'Muscle Group', 'Day 1 (Heavy)', 'Day 2 (Light)', 'Day 3 (Medium)', 'Total Weekly Sets']],
      body: volumeRows,
      theme: 'grid',
      headStyles: { fillColor: [40, 40, 40] },
      styles: { fontSize: 10, cellPadding: 4 },
      willDrawCell: (data) => {
        const rowData = volumeRows[data.row.index];
        if (rowData && (String(rowData[0]).startsWith('SUBTOTAL') || String(rowData[0]) === 'DAILY TOTALS')) {
          data.cell.styles.fontStyle = 'bold';
          data.cell.styles.fillColor = String(rowData[0]).startsWith('SUBTOTAL') ? [235, 242, 255] : [240, 240, 240];
        }
      }
    });
  }

  const date = new Date();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  const filename = `HLMPlan_${mm}${dd}${yy}.PDF`;
  doc.save(filename);
}
