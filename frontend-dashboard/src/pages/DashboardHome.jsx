import React, { useContext, useState, useEffect } from 'react';
import { AuthContext } from '../context/AuthContext';
import ImportCSV from '../components/ImportCSV';
import EventList from '../components/EventList';
import HallTvLivePreview from '../components/HallTvLivePreview';
import apiClient from '../api/apiClient';
import '../styles/dashboard.css';

const DashboardHome = () => {
  const { user, logout } = useContext(AuthContext);
  const [groupes, setGroupes] = useState([]);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('success');
  const [activeTab, setActiveTab] = useState('accueil');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectTab = (tab) => {
    setActiveTab(tab);
    setMobileOpen(false);
  };
  const [eventListKey, setEventListKey] = useState(0);
  const [activeAlertes, setActiveAlertes] = useState({ retards: [], absences: [], salles: [] });
  const [selectedAlertDate, setSelectedAlertDate] = useState('');
  const [selectedAlertProf, setSelectedAlertProf] = useState('');
  const [alertScope, setAlertScope] = useState('week'); // 'week' ou 'all'

  const JOURS_FR_JS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  const formatDateWithDay = (dateStr) => {
    if (!dateStr) return '';
    let parts, d;
    if (dateStr.includes('/')) {
      parts = dateStr.split('/');
      if (parts.length === 3) d = new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
    } else if (dateStr.includes('-')) {
      parts = dateStr.split('-');
      if (parts.length === 3) d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
    if (!d || isNaN(d.getTime())) return dateStr;
    const dayName = JOURS_FR_JS[d.getDay()];
    const formatted = dateStr.includes('/') ? dateStr : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    return `${dayName} ${formatted}`;
  };

  const getTodayIso = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const toInputDate = (dStr) => {
    if (!dStr) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return dStr;
    const parts = dStr.split('/');
    if (parts.length === 3) return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    return dStr;
  };

  const getLast30DaysIso = () => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const getPreviousMonthRangeIso = () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
    const fStr = `${firstDay.getFullYear()}-${String(firstDay.getMonth() + 1).padStart(2, '0')}-${String(firstDay.getDate()).padStart(2, '0')}`;
    const lStr = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`;
    return { start: fStr, end: lStr };
  };

  const detectGroupCycle = (grp) => {
    if (!grp) return 'Autre';
    const s = String(grp).toUpperCase();
    if (['GCL', 'GPH', 'DEH', 'GAS', 'GPT'].some(p => s.includes(p))) return 'Licence';
    if (['MDM', 'MPTH', 'ELOG', 'HSE'].some(p => s.includes(p))) return 'Master';
    if (['ITTI', 'IMS', 'CTM', 'EO', 'BDM', 'SL', 'INGTCG', 'CPTC', 'CPCP'].some(p => s.includes(p))) return 'Ingénieur';
    return 'Autre';
  };
  
  // Active planning period (professors & filières dynamiques)
  const [activePeriod, setActivePeriod] = useState({ active: false, professors: [], filieres: [], filieres_by_cycle: {} });
  const [selectedFiliere, setSelectedFiliere] = useState('');

  // Suivi des présences hebdomadaires & Recherche
  const [attendanceSearch, setAttendanceSearch] = useState('');
  const [attendanceData, setAttendanceData] = useState(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceDateStart, setAttendanceDateStart] = useState('');
  const [attendanceDateEnd, setAttendanceDateEnd] = useState('');
  const [exportingJournal, setExportingJournal] = useState(false);

  // Sauvegardes & Archives (Rétention : 3 mois)
  const [backups, setBackups] = useState([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupActionLoading, setBackupActionLoading] = useState(false);

  // Forms states
  const [raData, setRaData] = useState({
    type: 'ABSENCE',
    groupe: '',
    heure: '',
    motif: '',
    prof: '',
    date_debut: getTodayIso(),
    date_fin: ''
  });
  const [salleData, setSalleData] = useState({ groupe: '', ancienneSalle: '', nouvelleSalle: '' });
  const [eventData, setEventData] = useState({ titre: '', date: '', date_fin: '', heure_debut: '', lieu: '', mode_affichage: 'rotation', force_active: false, duree_affichage_sec: 10 });
  const [eventFile, setEventFile] = useState(null);
  const eventFileInputRef = React.useRef(null);
  const [carbone, setCarbone] = useState(0);
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState([]);
  const [logFilter, setLogFilter] = useState('');
  const [sallesGroupe, setSallesGroupe] = useState([]);
  const [raCustomGroup, setRaCustomGroup] = useState(false);
  const [salleCustomGroup, setSalleCustomGroup] = useState(false);
  const [profSeances, setProfSeances] = useState([]);
  const [profSeancesLoading, setProfSeancesLoading] = useState(false);
  const [autoFilledInfo, setAutoFilledInfo] = useState('');

  const seancesByDay = React.useMemo(() => {
    if (!profSeances || profSeances.length === 0) return [];
    const map = {};
    profSeances.forEach(s => {
      const key = s.date || 'Séances';
      if (!map[key]) {
        map[key] = {
          date: s.date,
          dayName: s.day_name || '',
          dateIso: s.date_iso || '',
          seances: []
        };
      }
      map[key].seances.push(s);
    });
    return Object.values(map);
  }, [profSeances]);

  const showNotification = (text, type = 'success') => {
    setMessage(text);
    setMessageType(type);
  };

  const fetchActivePeriod = async () => {
    try {
      const res = await apiClient.get('/dashboard/active-period-data');
      setActivePeriod(res.data || { active: false, professors: [], filieres: [] });
    } catch (err) {
      console.error('Erreur chargement période active:', err);
    }
  };

  const fetchAttendance = async (prof = attendanceSearch, filiere = selectedFiliere, dStart = attendanceDateStart, dEnd = attendanceDateEnd) => {
    try {
      setAttendanceLoading(true);
      const params = new URLSearchParams();
      if (prof) params.append('prof', prof);
      if (filiere) params.append('filiere', filiere);
      if (dStart) params.append('date_debut', dStart);
      if (dEnd) params.append('date_fin', dEnd);
      const res = await apiClient.get(`/dashboard/attendance?${params.toString()}`);
      setAttendanceData(res.data);
    } catch (err) {
      console.error('Erreur chargement présences:', err);
    } finally {
      setAttendanceLoading(false);
    }
  };

  const handleExportJournal = async () => {
    try {
      setExportingJournal(true);
      const params = new URLSearchParams();
      if (attendanceDateStart) params.append('date_debut', attendanceDateStart);
      if (attendanceDateEnd) params.append('date_fin', attendanceDateEnd);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiClient.get(`/export-journal${qs}`, { responseType: 'blob' });
      const blob = new Blob([res.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const todayStr = new Date().toISOString().split('T')[0];
      a.download = `Journal_Final_ESITH_${todayStr}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showNotification('Journal final exporté avec succès (.xlsx)', 'success');
    } catch (err) {
      console.error('Erreur export journal:', err);
      showNotification("Erreur lors du téléchargement du journal Excel", 'danger');
    } finally {
      setExportingJournal(false);
    }
  };

  const fetchBackups = async () => {
    try {
      setBackupsLoading(true);
      const res = await apiClient.get('/dashboard/backups');
      setBackups(res.data || []);
    } catch (err) {
      console.error('Erreur chargement des sauvegardes:', err);
    } finally {
      setBackupsLoading(false);
    }
  };

  const handleDownloadBackup = async (id, originalName) => {
    try {
      const res = await apiClient.get(`/dashboard/backups/${id}/download`, { responseType: 'blob' });
      const blob = new Blob([res.data]);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showNotification(`Téléchargement de "${originalName}" réussi`, 'success');
    } catch (err) {
      console.error('Erreur téléchargement sauvegarde:', err);
      showNotification("Erreur lors du téléchargement du fichier archivé", 'danger');
    }
  };

  const handleCleanExpiredBackups = async () => {
    try {
      setBackupActionLoading(true);
      const res = await apiClient.post('/dashboard/backups/clean');
      const count = res.data.deleted_count || 0;
      showNotification(`Nettoyage terminé : ${count} fichier(s) expiré(s) (> 3 mois) écrasé(s)/supprimé(s).`, 'success');
      fetchBackups();
    } catch (err) {
      console.error('Erreur nettoyage des sauvegardes:', err);
      showNotification("Erreur lors de la purge des sauvegardes expirées", 'danger');
    } finally {
      setBackupActionLoading(false);
    }
  };

  const handleCreateDbBackup = async () => {
    try {
      setBackupActionLoading(true);
      const res = await apiClient.post('/dashboard/backups/create-db-backup');
      showNotification(`Sauvegarde Excel complète créée avec succès : ${res.data.filename}`, 'success');
      fetchBackups();
    } catch (err) {
      console.error('Erreur création sauvegarde BDD:', err);
      showNotification("Erreur lors de la création de la sauvegarde", 'danger');
    } finally {
      setBackupActionLoading(false);
    }
  };

  const fetchGroupes = async () => {
    try {
      const res = await apiClient.get('/dashboard/groupes');
      setGroupes(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleGroupeSalleChange = async (groupe) => {
    setSalleData(prev => ({ ...prev, groupe }));
    if (!groupe) {
      setSallesGroupe([]);
      return;
    }
    try {
      const res = await apiClient.get(`/dashboard/salles?groupe=${encodeURIComponent(groupe)}`);
      const list = res.data || [];
      setSallesGroupe(list);
      // Auto-remplit l'ancienne salle si une seule est trouvée et le champ est vide
      if (list.length === 1 && !salleData.ancienneSalle) {
        setSalleData(prev => ({ ...prev, groupe, ancienneSalle: list[0] }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAlertes = async (scopeParam) => {
    try {
      const scope = scopeParam !== undefined ? scopeParam : alertScope;
      const urlParams = scope === 'all' ? '?scope=all' : '';
      const [resR, resA, resS] = await Promise.all([
        apiClient.get(`/retards${urlParams}`),
        apiClient.get(`/absences${urlParams}`),
        apiClient.get(`/changements-salle${urlParams}`),
      ]);
      setActiveAlertes({
        retards: resR.data || [],
        absences: resA.data || [],
        salles: resS.data || [],
      });
    } catch (err) {
      console.error(err);
    }
  };

  const normDateStr = (d) => {
    if (!d) return '';
    if (d.includes('-')) {
      const parts = d.split('-');
      if (parts.length === 3) return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
    }
    return d;
  };

  const matchesSelectedDate = (itemDate) => {
    if (!selectedAlertDate) return true;
    return normDateStr(itemDate) === normDateStr(selectedAlertDate);
  };

  const matchesSelectedProf = (itemProf) => {
    if (!selectedAlertProf) return true;
    return String(itemProf || '').trim().toLowerCase() === selectedAlertProf.trim().toLowerCase();
  };

  const matchesAlertFilter = (item) => {
    if (!item) return false;
    return matchesSelectedFiliere(item.groupe) && matchesSelectedDate(item.date) && matchesSelectedProf(item.prof);
  };

  const availableAlertProfs = React.useMemo(() => {
    const profMap = new Map();
    [...activeAlertes.absences, ...activeAlertes.retards].forEach(item => {
      if (item.prof) {
        const pName = String(item.prof).trim();
        profMap.set(pName, (profMap.get(pName) || 0) + 1);
      }
    });
    return Array.from(profMap.entries())
      .map(([prof, count]) => ({ prof, count }))
      .sort((a, b) => a.prof.localeCompare(b.prof));
  }, [activeAlertes]);

  const availableAlertDates = React.useMemo(() => {
    const datesMap = new Map();
    [...activeAlertes.absences, ...activeAlertes.retards, ...activeAlertes.salles].forEach(item => {
      if (item.date) {
        const norm = normDateStr(item.date);
        datesMap.set(norm, (datesMap.get(norm) || 0) + 1);
      }
    });
    return Array.from(datesMap.entries())
      .map(([date, count]) => ({ date, count, label: formatDateWithDay(date) }))
      .sort((a, b) => {
        const parse = (s) => {
          const p = s.split('/');
          return p.length === 3 ? new Date(p[2], p[1] - 1, p[0]).getTime() : 0;
        };
        return parse(a.date) - parse(b.date);
      });
  }, [activeAlertes]);

  const fetchStats = async () => {
    try {
      const res = await apiClient.get('/stats');
      setStats(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchJournal = async () => {
    try {
      const res = await apiClient.get('/journal');
      setLogs(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    const fetchCarbone = async () => {
      try {
        const res = await apiClient.get('/config/carbone');
        setCarbone(res.data.empreinte_carbone || 0);
      } catch (err) {}
    };
    fetchGroupes();
    fetchCarbone();
    fetchActivePeriod();
    fetchAttendance();
    fetchBackups();
    if (user.role === 'Admin') {
      fetchStats();
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'accueil') {
      if (user.role === 'Admin') {
        fetchStats();
      }
    } else if (activeTab === 'alertes') {
      fetchAlertes();
      fetchGroupes();
      fetchActivePeriod();
    } else if (activeTab === 'presences') {
      fetchActivePeriod();
      fetchAttendance(attendanceSearch, selectedFiliere);
    } else if (activeTab === 'planning') {
      fetchActivePeriod();
    } else if (activeTab === 'sauvegardes') {
      fetchBackups();
    } else if (activeTab === 'journal') {
      fetchJournal();
    }
  }, [activeTab]);

  const groupedGroupes = React.useMemo(() => {
    const map = { Licence: [], Ingénieur: [], Master: [], Autre: [] };
    (groupes || []).forEach(g => {
      const cyc = detectGroupCycle(g);
      (map[cyc] || map.Autre).push(g);
    });
    return map;
  }, [groupes]);

  const matchesSelectedFiliere = (itemGroupe) => {
    if (!selectedFiliere) return true;
    const grp = String(itemGroupe || '').toUpperCase();
    if (selectedFiliere.startsWith('CYCLE:')) {
      const cyc = selectedFiliere.split(':')[1];
      const filList = activePeriod.filieres_by_cycle?.[cyc] || [];
      return filList.some(fil => grp.includes(fil));
    }
    return grp.includes(selectedFiliere.toUpperCase());
  };

  const fetchProfSeances = async (prof, dateDebut, dateFin, currentHeure) => {
    if (!prof) {
      setProfSeances([]);
      setAutoFilledInfo('');
      return;
    }
    try {
      setProfSeancesLoading(true);
      const params = new URLSearchParams();
      params.append('prof', prof);
      if (dateDebut) params.append('date', dateDebut);
      if (dateFin && dateFin !== dateDebut) params.append('date_fin', dateFin);
      if (currentHeure) params.append('heure', currentHeure);

      const res = await apiClient.get(`/dashboard/seances-prof?${params.toString()}`);
      const data = res.data || {};
      const list = data.seances || [];
      setProfSeances(list);

      const isMulti = Boolean(dateFin && dateFin > dateDebut);
      const isAllDay = Boolean(currentHeure && /toute|journee|journée|all/i.test(currentHeure));

      if (isMulti) {
        const autoGrp = list.length > 0 && list.every(s => s.groupe === list[0].groupe)
          ? list[0].groupe
          : 'Tous les groupes';
        setRaData(prev => ({
          ...prev,
          groupe: autoGrp,
          heure: 'Toute la journée'
        }));
        setAutoFilledInfo(
          list.length > 0
            ? `Période multi-jours : s'applique aux ${list.length} séance(s) programmée(s)`
            : `Aucune séance programmée pour ${prof} sur cette période`
        );
      } else if (isAllDay) {
        setRaData(prev => ({
          ...prev,
          groupe: data.suggested_groupe || 'Tous les groupes'
        }));
        setAutoFilledInfo(
          list.length > 0
            ? `Toute la journée : s'applique aux ${list.length} séance(s) programmée(s)`
            : `Aucune séance programmée pour ${prof} à cette date`
        );
      } else if (data.suggested_groupe) {
        setRaData(prev => ({
          ...prev,
          groupe: data.suggested_groupe,
          heure: prev.heure || data.suggested_heure || ''
        }));
        if (list.length === 1) {
          setAutoFilledInfo(`Séance unique : ${data.suggested_heure} avec ${data.suggested_groupe}`);
        } else if (data.suggested_heure) {
          setAutoFilledInfo(`Séance de ${data.suggested_heure} : groupe ${data.suggested_groupe}`);
        }
      } else if (list.length === 0) {
        setRaData(prev => ({ ...prev, groupe: '' }));
        setAutoFilledInfo('');
      }
    } catch (err) {
      console.error('Erreur chargement séances prof:', err);
    } finally {
      setProfSeancesLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'alertes' && raData.prof) {
      fetchProfSeances(raData.prof, raData.date_debut, raData.date_fin, raData.heure);
    } else {
      setProfSeances([]);
      setAutoFilledInfo('');
    }
  }, [activeTab, raData.prof, raData.date_debut, raData.date_fin]);

  const handleHeureSelect = (heureVal, forceGroup, sessionObj) => {
    const isAllDay = /toute|journee|journée|all/i.test(heureVal);
    const isMulti = Boolean(raData.date_fin && raData.date_fin > raData.date_debut);

    // Clic sur une séance précise (unitaire ou au sein d'une sélection multi-jours)
    if (sessionObj) {
      setRaData(prev => ({
        ...prev,
        heure: heureVal,
        groupe: forceGroup || sessionObj.groupe,
        date_debut: sessionObj.date_iso || prev.date_debut,
        date_fin: '' // Isole l'alerte sur ce jour précis
      }));
      const dayLabel = sessionObj.day_name ? `${sessionObj.day_name} ` : '';
      setAutoFilledInfo(`Séance du ${dayLabel}${sessionObj.date} à ${sessionObj.horaire} : Groupe ${forceGroup || sessionObj.groupe} (${sessionObj.module || sessionObj.salle || ''})`);
      return;
    }

    if (isMulti || isAllDay) {
      const allGrp = profSeances.length > 0 && profSeances.every(s => s.groupe === profSeances[0].groupe)
        ? profSeances[0].groupe
        : 'Tous les groupes';
      setRaData(prev => ({ ...prev, heure: heureVal, groupe: allGrp }));
      setAutoFilledInfo(isMulti
        ? `Toute la période : s'applique à toutes les séances (${profSeances.length} séance(s) programmée(s))`
        : `Toute la journée : s'applique à toutes les séances (${profSeances.length} séance(s) programmée(s))`
      );
      return;
    }

    if (forceGroup) {
      setRaData(prev => ({ ...prev, heure: heureVal, groupe: forceGroup }));
      return;
    }

    // Recherche de correspondance dans profSeances
    let matchedGroup = '';
    let matchedDetails = '';
    if (profSeances && profSeances.length > 0) {
      const match = profSeances.find(s => {
        if (s.horaire === heureVal || s.hd === heureVal) return true;
        const hClean = heureVal.replace(/\s+/g, '');
        const sClean = s.horaire.replace(/\s+/g, '');
        return sClean.includes(hClean) || hClean.includes(s.hd);
      });
      if (match) {
        matchedGroup = match.groupe;
        const dayLabel = match.day_name ? `${match.day_name} ` : '';
        matchedDetails = `Séance du ${dayLabel}${match.date} à ${match.horaire} : Groupe ${match.groupe} (${match.module || match.salle || ''})`;
      }
    }

    setRaData(prev => ({
      ...prev,
      heure: heureVal,
      groupe: matchedGroup || prev.groupe
    }));

    if (matchedGroup) {
      setAutoFilledInfo(matchedDetails);
    }
  };

  const handleRA = async (e) => {
    e.preventDefault();
    try {
      const isAllDay = /toute|journee|journée|all/i.test(raData.heure);
      const isMulti = Boolean(raData.date_fin && raData.date_fin !== raData.date_debut);

      let finalGroupe = raData.groupe;
      if (!finalGroupe && (isAllDay || isMulti)) {
        finalGroupe = 'Tous les groupes';
      }

      const payload = {
        type: raData.type,
        prof: raData.prof,
        groupe: finalGroupe || raData.groupe,
        heure: isAllDay ? 'Toute la journée' : (isMulti && !raData.heure ? 'Toute la journée' : raData.heure),
        motif: raData.motif,
        date_debut: raData.date_debut,
        date_fin: raData.type === 'ABSENCE' ? raData.date_fin : '',
        date: raData.date_debut
      };
      const res = await apiClient.post('/declare-retard-absence', payload);
      const nbSeancesMsg = res.data?.nb_seances ? ` (${res.data.nb_seances} séance(s))` : '';
      let successMsg = '';
      if (raData.type === 'ABSENCE') {
        if (raData.date_fin && raData.date_fin !== raData.date_debut) {
          successMsg = `Absence (${raData.prof || 'Professeur'}) déclarée pour les séances programmées (${res.data?.periode || `du ${raData.date_debut} au ${raData.date_fin}`})${nbSeancesMsg}`;
        } else if (isAllDay) {
          successMsg = `Absence (${raData.prof || 'Professeur'}) déclarée pour toute la journée du ${raData.date_debut}${nbSeancesMsg}`;
        } else {
          successMsg = `Absence (${raData.prof || 'Professeur'}) déclarée pour le groupe ${finalGroupe} (${raData.date_debut})`;
        }
      } else {
        if (isAllDay) {
          successMsg = `Retard (${raData.prof || 'Professeur'}) déclaré pour toute la journée du ${raData.date_debut}${nbSeancesMsg}`;
        } else {
          successMsg = `Retard (${raData.prof || 'Professeur'}) déclaré pour le groupe ${finalGroupe} (${raData.date_debut})`;
        }
      }
      showNotification(successMsg, 'success');

      // Bascule automatiquement vers '30 derniers jours' si la date déclarée est antérieure à cette semaine
      const nowD = new Date();
      const dayOfWeek = (nowD.getDay() + 6) % 7;
      const currentMonday = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() - dayOfWeek);
      const declaredEnd = raData.date_fin ? new Date(`${raData.date_fin}T00:00:00`) : new Date(`${raData.date_debut}T00:00:00`);
      const nextScope = (!isNaN(declaredEnd.getTime()) && declaredEnd < currentMonday) ? 'all' : alertScope;
      if (nextScope !== alertScope) {
        setAlertScope(nextScope);
      }

      setRaData({
        type: raData.type,
        prof: '',
        groupe: '',
        heure: '',
        motif: '',
        date_debut: getTodayIso(),
        date_fin: ''
      });
      setProfSeances([]);
      setAutoFilledInfo('');
      fetchAlertes(nextScope);
      fetchAttendance(attendanceSearch, selectedFiliere);
    } catch (err) {
      console.error(err);
      const detail = err.response?.data?.error || err.response?.data?.message || 'Erreur lors de la déclaration';
      showNotification(detail, 'danger');
    }
  };

  const handleSalle = async (e) => {
    e.preventDefault();
    try {
      const res = await apiClient.post('/changement-salle', salleData);
      const count = res.data?.seances_modifiees || 0;
      showNotification(`Changement de salle appliqué avec succès pour ${salleData.groupe} (${count} séance(s) mise(s) à jour)`, 'success');
      setSalleData({ groupe: '', ancienneSalle: '', nouvelleSalle: '' });
      fetchAlertes();
    } catch (err) {
      console.error(err);
      const detail = err.response?.data?.error || err.response?.data?.message || 'Erreur de modification de salle';
      showNotification(detail, 'danger');
    }
  };

  const handleDeleteRetard = async (id) => {
    if (window.confirm('Supprimer ce retard ?')) {
      try {
        await apiClient.delete(`/retards/${id}`);
        showNotification('Retard supprimé avec succès', 'success');
        fetchAlertes();
      } catch (err) {
        showNotification(err.response?.data?.error || 'Erreur lors de la suppression', 'danger');
      }
    }
  };

  const handleDeleteAbsence = async (id, deleteAll = false) => {
    const confirmMsg = deleteAll
      ? 'Supprimer toute la période multi-jours pour ce professeur ?'
      : 'Supprimer cette absence pour ce jour précis ?';
    if (window.confirm(confirmMsg)) {
      try {
        await apiClient.delete(`/absences/${id}${deleteAll ? '?delete_all=true' : ''}`);
        showNotification(deleteAll ? 'Période d\'absence supprimée avec succès' : 'Absence supprimée avec succès', 'success');
        fetchAlertes();
      } catch (err) {
        showNotification(err.response?.data?.error || 'Erreur lors de la suppression', 'danger');
      }
    }
  };

  const handleDeleteSalle = async (id) => {
    if (window.confirm('Annuler ce changement de salle ?')) {
      try {
        await apiClient.delete(`/changements-salle/${id}`);
        showNotification('Changement de salle annulé avec succès', 'success');
        fetchAlertes();
      } catch (err) {
        showNotification(err.response?.data?.error || 'Erreur lors de l\'annulation', 'danger');
      }
    }
  };

  const handleEvent = async (e) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append('titre', eventData.titre);
      formData.append('date', eventData.date);
      if (eventData.date_fin) formData.append('date_fin', eventData.date_fin);
      formData.append('heure_debut', eventData.heure_debut || '');
      formData.append('lieu', eventData.lieu || '');
      formData.append('mode_affichage', eventData.mode_affichage || 'rotation');
      formData.append('force_active', eventData.force_active ? 'true' : 'false');
      formData.append('duree_affichage_sec', eventData.duree_affichage_sec || 10);
      if (eventFile) {
        formData.append('file', eventFile);
      }

      await apiClient.post('/events', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      showNotification('Événement enregistré avec succès', 'success');
      setEventData({ titre: '', date: '', date_fin: '', heure_debut: '', lieu: '', mode_affichage: 'rotation', force_active: false, duree_affichage_sec: 10 });
      setEventFile(null);
      if (eventFileInputRef.current) eventFileInputRef.current.value = '';
      setEventListKey(prev => prev + 1); // Force EventList refresh
    } catch (err) {
      console.error(err);
      showNotification(err.response?.data?.error || 'Erreur lors de l\'ajout', 'danger');
    }
  };

  const handleCarbone = async (e) => {
    e.preventDefault();
    try {
      await apiClient.post('/config/carbone', { empreinte_carbone: Number(carbone) });
      showNotification('Empreinte carbone mise à jour !', 'success');
    } catch (err) {
      showNotification(err.response?.data?.error || 'Erreur de mise à jour', 'danger');
    }
  };

  const canAccess = (roles) => roles.includes(user.role) || user.role === 'Admin';

  return (
    <div className="dash-layout">
      {/* Mobile Backdrop */}
      <div 
        className={`dash-backdrop ${mobileOpen ? 'show' : ''}`} 
        onClick={() => setMobileOpen(false)} 
        aria-hidden="true"
      />

      {/* Sidebar */}
      <aside className={`dash-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className={`text-center border-bottom flex-shrink-0 bg-white position-relative ${sidebarCollapsed ? 'p-2' : 'p-3'}`}>
          {sidebarCollapsed ? (
            <div className="d-flex flex-column align-items-center gap-2 py-1">
              <button 
                type="button" 
                className="sidebar-toggle-btn shadow-sm" 
                onClick={() => setSidebarCollapsed(false)}
                title="Agrandir / Ouvrir le menu"
                aria-label="Agrandir / Ouvrir le menu"
                style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                ▶
              </button>
              <img 
                src="/static/esith-couleur-600x315-cropped-2.png" 
                alt="ESITH" 
                className="sidebar-logo" 
                style={{ height: '30px', maxWidth: '48px', objectFit: 'contain' }} 
              />
            </div>
          ) : (
            <>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="d-none d-lg-block" style={{ width: '28px' }}></span>
                <img 
                  src="/static/esith-couleur-600x315-cropped-2.png" 
                  alt="ESITH" 
                  className="sidebar-logo mx-auto" 
                  style={{ height: '65px', objectFit: 'contain', transition: 'height 0.2s' }} 
                />
                {/* Desktop collapse toggle */}
                <button 
                  type="button" 
                  className="sidebar-toggle-btn d-none d-lg-inline-flex shadow-sm" 
                  onClick={() => setSidebarCollapsed(true)}
                  title="Fermer / Réduire le menu"
                  aria-label="Fermer / Réduire le menu"
                  style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  ◀
                </button>
                {/* Mobile close button */}
                <button 
                  type="button" 
                  className="btn-close d-lg-none" 
                  onClick={() => setMobileOpen(false)}
                  aria-label="Fermer le menu"
                />
              </div>
              <div className="role-badge mx-auto" style={{ width: 'fit-content' }}>{user.role}</div>
            </>
          )}
        </div>
        
        <div className="list-group list-group-flush dash-menu-list p-2 p-lg-3 gap-2">
          <button 
            onClick={() => selectTab('accueil')} 
            className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'accueil' ? 'active' : ''}`}
            title="Tableau de bord"
          >
            <span className="dash-menu-icon me-2">📊</span>
            <span className="dash-menu-text">Tableau de bord</span>
          </button>

          <button 
            onClick={() => selectTab('ecran_hall')} 
            className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'ecran_hall' ? 'active' : ''}`}
            title="Aperçu en direct de l'Écran du Hall (TV)"
          >
            <span className="dash-menu-icon me-2">📺</span>
            <span className="dash-menu-text">Écran Hall (Direct)</span>
            <span className="badge bg-success ms-auto small" style={{ fontSize: '0.62rem', padding: '3px 6px' }}>Live</span>
          </button>
          
          {canAccess(['DEE']) && (
            <button 
              onClick={() => selectTab('planning')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'planning' ? 'active' : ''}`}
              title="Imports Plannings"
            >
              <span className="dash-menu-icon me-2">📋</span>
              <span className="dash-menu-text">Imports Plannings</span>
            </button>
          )}

          {canAccess(['Scolarite', 'DEE']) && (
            <button 
              onClick={() => selectTab('presences')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'presences' ? 'active' : ''}`}
              title="Suivi des Présences Professeurs"
            >
              <span className="dash-menu-icon me-2">👨‍🏫</span>
              <span className="dash-menu-text">Suivi Présences</span>
            </button>
          )}

          {canAccess(['Scolarite', 'DEE']) && (
            <button 
              onClick={() => selectTab('alertes')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'alertes' ? 'active' : ''}`}
              title="Alertes & Salles"
            >
              <span className="dash-menu-icon me-2">🔔</span>
              <span className="dash-menu-text">Alertes & Salles</span>
            </button>
          )}

          {canAccess(['DEE', 'DRE']) && (
            <button 
              onClick={() => selectTab('evenements')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'evenements' ? 'active' : ''}`}
              title="Événements"
            >
              <span className="dash-menu-icon me-2">📅</span>
              <span className="dash-menu-text">Événements</span>
            </button>
          )}

          {canAccess(['DRE']) && (
            <button 
              onClick={() => selectTab('re')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 're' ? 'active' : ''}`}
              title="Relations Entreprises"
            >
              <span className="dash-menu-icon me-2">🏢</span>
              <span className="dash-menu-text">Relations Entreprises</span>
            </button>
          )}

          {canAccess(['FC']) && (
            <button 
              onClick={() => selectTab('fc')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'fc' ? 'active' : ''}`}
              title="Formation Continue"
            >
              <span className="dash-menu-icon me-2">📚</span>
              <span className="dash-menu-text">Formation Continue</span>
            </button>
          )}

          {user.role === 'Admin' && (
            <button 
              onClick={() => selectTab('journal')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'journal' ? 'active' : ''}`}
              title="Journal d'actions"
            >
              <span className="dash-menu-icon me-2">📜</span>
              <span className="dash-menu-text">Journal d'actions</span>
            </button>
          )}

          {/* Sauvegardes : Dernier onglet de la sidebar */}
          {canAccess(['DEE']) && (
            <button 
              onClick={() => selectTab('sauvegardes')} 
              className={`list-group-item list-group-item-action rounded dash-menu-item ${activeTab === 'sauvegardes' ? 'active' : ''}`}
              title="Sauvegardes & Archives (3 mois)"
            >
              <span className="dash-menu-icon me-2">📦</span>
              <span className="dash-menu-text">Sauvegardes</span>
            </button>
          )}
        </div>
        
        <div className="p-3 border-top text-center bg-white flex-shrink-0 mt-auto">
          <button 
            className="btn btn-logout w-100 rounded-pill d-flex align-items-center justify-content-center gap-2 py-2" 
            onClick={logout}
            title="Déconnexion"
          >
            <span>🚪</span>
            <span className="btn-logout-text">Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="dash-main">
        <header className="dash-topbar">
          <div className="d-flex align-items-center gap-3">
            {/* Bouton pour fermer / ouvrir la barre latérale (Desktop & Mobile) */}
            <button 
              type="button" 
              className="dash-hamburger shadow-sm" 
              onClick={() => {
                if (window.innerWidth < 992) {
                  setMobileOpen(prev => !prev);
                } else {
                  setSidebarCollapsed(prev => !prev);
                }
              }}
              title={sidebarCollapsed ? "Agrandir / Ouvrir le menu" : "Fermer / Réduire le menu"}
              aria-label="Basculer le menu"
            >
              ☰
            </button>
            <div>
              <h2 className="dash-title mb-0 fs-4 fs-md-3">Bienvenue, {user.username} 👋</h2>
              <span className="text-muted small">
                Session active • Rôle : <strong style={{ color: '#0B4F6C' }}>{user.role}</strong>
              </span>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'ecran_hall' ? 'btn-primary' : 'btn-outline-primary'} d-flex align-items-center gap-1 shadow-sm`}
              onClick={() => selectTab('ecran_hall')}
              title="Aperçu en direct de l'Écran du Hall"
            >
              📺 <span className="d-none d-md-inline">Direct Hall</span>
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-success d-flex align-items-center gap-1 shadow-sm"
              onClick={handleExportJournal}
              disabled={exportingJournal}
              title="Télécharger le Journal Final multi-feuilles (.xlsx)"
            >
              {exportingJournal ? '⏳ Export...' : '📊 Exporter le Journal Final (.xlsx)'}
            </button>
            <span className="dash-tab-badge d-none d-sm-inline-block">
              {activeTab === 'accueil' && '📊 Tableau de bord'}
              {activeTab === 'ecran_hall' && '📺 Écran du Hall en direct'}
              {activeTab === 'planning' && '📋 Imports Plannings'}
              {activeTab === 'presences' && '👨‍🏫 Suivi des Présences'}
              {activeTab === 'alertes' && '🔔 Alertes & Salles'}
              {activeTab === 'evenements' && '📅 Événements'}
              {activeTab === 're' && '🏢 Relations Entreprises'}
              {activeTab === 'fc' && '📚 Formation Continue'}
              {activeTab === 'journal' && '📜 Journal d\'actions'}
              {activeTab === 'sauvegardes' && '📦 Sauvegardes & Archives'}
            </span>
          </div>
        </header>

        <div className="dash-scroll-content">
          {message && (
            <div
              className={`alert ${messageType === 'danger' ? 'alert-danger' : 'alert-success'} alert-dismissible fade show shadow-sm border-0`}
              style={
                messageType === 'danger'
                  ? { backgroundColor: '#f8d7da', color: '#842029', fontWeight: '600', border: '1px solid #f5c2c7' }
                  : { backgroundColor: '#D4E24C', color: '#0B4F6C', fontWeight: '600' }
              }
            >
              <span className="me-2">{messageType === 'danger' ? '⚠️' : '✅'}</span>
              {message}
              <button type="button" className="btn-close" onClick={() => setMessage('')}></button>
            </div>
          )}

          <div className="row">
          {/* ACCUEIL */}
          {activeTab === 'accueil' && (
            <div className="col-12">
              <div className="dash-card p-4 mb-4">
                <div className="card-header-accent bg-primary"></div>
                <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
                  <div>
                    <h4 className="fw-bold mb-2" style={{ color: '#0B4F6C' }}>Vue d'ensemble</h4>
                    <p className="text-muted fs-6 mb-0">Gérez et supervisez l'affichage dynamique du Hall ESITH en temps réel.</p>
                  </div>
                  <button 
                    type="button" 
                    className="btn btn-premium d-flex align-items-center gap-2 px-3 py-2"
                    onClick={() => selectTab('ecran_hall')}
                    title="Ouvrir la page de l'Écran du Hall"
                  >
                    <span>📺</span>
                    <span className="fw-bold">Voir l'Écran TV en direct</span>
                  </button>
                </div>
              </div>

              {/* STATISTIQUES GÉNÉRALES EN TEMPS RÉEL (Intégrées dans le Tableau de bord) */}
              {user.role === 'Admin' && (
                <div className="dash-card p-4 mb-4 position-relative">
                  <div className="card-header-accent" style={{ backgroundColor: '#0B4F6C' }}></div>
                  <div className="card-body">
                    <div className="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
                      <div>
                        <h4 className="fw-bold mb-1" style={{ color: '#0B4F6C' }}>📊 Statistiques Générales en Temps Réel</h4>
                        <p className="text-muted small mb-0">Données en direct de la base Smart ESITH (Date : {stats?.date || 'Aujourd\'hui'})</p>
                      </div>
                      <button type="button" className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1" onClick={fetchStats}>
                        <span>🔄</span>
                        <span>Rafraîchir</span>
                      </button>
                    </div>

                    {stats ? (
                      <>
                        <div className="dash-kpi-grid mb-4">
                          <div className="dash-kpi-card" style={{ borderLeft: '4px solid #0B4F6C' }}>
                            <div className="text-muted small fw-bold text-uppercase">Séances Aujourd'hui</div>
                            <div className="dash-kpi-value" style={{ color: '#0B4F6C' }}>{stats.cours_aujourdhui}</div>
                          </div>
                          <div className="dash-kpi-card" style={{ borderLeft: '4px solid #34495e' }}>
                            <div className="text-muted small fw-bold text-uppercase">Total Séances Base</div>
                            <div className="dash-kpi-value text-secondary">{stats.total_cours}</div>
                          </div>
                          <div className="dash-kpi-card" style={{ borderLeft: '4px solid #c3d601' }}>
                            <div className="text-muted small fw-bold text-uppercase">Événements à Venir</div>
                            <div className="dash-kpi-value" style={{ color: '#7a8700' }}>{stats.evenements_a_venir}</div>
                          </div>
                          <div className="dash-kpi-card" style={{ borderLeft: '4px solid #e74c3c', backgroundColor: '#fdf2f2' }}>
                            <div className="text-muted small fw-bold text-uppercase">Absences Déclarées</div>
                            <div className="dash-kpi-value text-danger">{stats.absences_aujourdhui}</div>
                          </div>
                          <div className="dash-kpi-card" style={{ borderLeft: '4px solid #f39c12', backgroundColor: '#fef9ee' }}>
                            <div className="text-muted small fw-bold text-uppercase">Retards Déclarés</div>
                            <div className="dash-kpi-value text-warning">{stats.retards_aujourdhui}</div>
                          </div>
                          <div className="dash-kpi-card" style={{ borderLeft: '4px solid #145a32', backgroundColor: '#f0f9f4' }}>
                            <div className="text-muted small fw-bold text-uppercase">Changements Salle</div>
                            <div className="dash-kpi-value" style={{ color: '#145a32' }}>{stats.changements_aujourdhui}</div>
                          </div>
                        </div>

                        <div className="p-4 rounded border bg-light">
                          <h5 className="fw-bold mb-3" style={{ color: '#0B4F6C' }}>Séances du jour par Cycle / Type</h5>
                          <div className="dash-cycle-grid">
                            {stats.par_cycle && Object.entries(stats.par_cycle).map(([cycle, count]) => (
                              <div key={cycle} className="d-flex justify-content-between align-items-center p-2 bg-white rounded shadow-sm">
                                <span className="fw-bold text-truncate me-2">{cycle}</span>
                                <span className="badge bg-primary rounded-pill px-3 py-2 flex-shrink-0">{count}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-center py-4 text-muted">
                        <div className="spinner-border spinner-border-sm me-2" role="status"></div>
                        Chargement des statistiques...
                      </div>
                    )}
                  </div>
                </div>
              )}

              {canAccess(['Admin', 'Scolarite', 'DRE']) && (
                <div className="dash-card p-4">
                  <div className="card-header-accent" style={{ backgroundColor: '#c3d601' }}></div>
                  <div className="card-body">
                    <h5 className="fw-bold mb-4" style={{ color: '#0B4F6C' }}>Paramètres d'affichage</h5>
                    <form onSubmit={handleCarbone} className="d-flex flex-wrap align-items-center gap-3">
                      <label className="fw-bold fs-5">Empreinte Carbone (%) :</label>
                      <input type="number" min="0" max="100" className="dash-input" style={{ width: '120px', fontSize: '1.2rem' }} value={carbone} onChange={e => setCarbone(e.target.value)} />
                      <button type="submit" className="btn-pistachio px-4 fw-bold">Mettre à jour</button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ÉCRAN DU HALL EN DIRECT */}
          {activeTab === 'ecran_hall' && (
            <div className="col-12">
              <HallTvLivePreview />
            </div>
          )}

          {/* PLANNINGS */}
          {activeTab === 'planning' && canAccess(['DEE']) && (
            <div className="col-12">
              <div className="dash-card p-4">
                <div className="card-header-accent" style={{ backgroundColor: '#8e44ad' }}></div>
                <div className="card-body">
                  <h4 className="fw-bold mb-4" style={{ color: '#0B4F6C' }}>Plannings Formation Initiale</h4>
                  <ImportCSV 
                    endpoint="/dashboard/import-planning" 
                    title="Importer le fichier CSV/Excel" 
                    onSuccess={fetchBackups}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SAUVEGARDES & ARCHIVES 3 MOIS (Feuille Seule / Onglet Dédié) */}
          {activeTab === 'sauvegardes' && canAccess(['DEE']) && (
            <div className="col-12">
              <div className="dash-card p-4">
                <div className="card-header-accent" style={{ backgroundColor: '#0B4F6C' }}></div>
                <div className="card-body">
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                    <div>
                      <h4 className="fw-bold mb-1" style={{ color: '#0B4F6C' }}>
                        📦 Sauvegardes & Archives des Fichiers (Rétention : 3 mois)
                      </h4>
                      <p className="text-muted small mb-0">
                        Chaque import (plannings FI/FC, relations entreprises, affiches, base SQLite) est archivé automatiquement pendant 90 jours. Les fichiers sont automatiquement écrasés et supprimés après cette durée.
                      </p>
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                      <button
                        className="btn btn-outline-primary btn-sm d-flex align-items-center gap-1"
                        onClick={handleCreateDbBackup}
                        disabled={backupActionLoading}
                        title="Créer immédiatement une sauvegarde complète au format Excel multi-feuilles (.xlsx) avec rétention de 3 mois"
                      >
                        <span>📊</span>
                        <span>Sauvegarder en Excel (.xlsx)</span>
                      </button>
                      <button
                        className="btn btn-outline-warning btn-sm d-flex align-items-center gap-1"
                        onClick={handleCleanExpiredBackups}
                        disabled={backupActionLoading}
                        title="Vérifier et écraser/supprimer immédiatement tous les fichiers expirés (> 90 jours)"
                      >
                        <span>🧹</span>
                        <span>Purger expirés (&gt; 3 mois)</span>
                      </button>
                      <button
                        className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-1"
                        onClick={fetchBackups}
                        disabled={backupsLoading}
                        title="Actualiser la liste des archives"
                      >
                        <span>🔄</span>
                        <span>Actualiser</span>
                      </button>
                    </div>
                  </div>

                  {backupsLoading ? (
                    <div className="text-center py-4">
                      <div className="spinner-border text-primary" role="status">
                        <span className="visually-hidden">Chargement...</span>
                      </div>
                      <div className="text-muted small mt-2">Chargement des archives de sauvegarde...</div>
                    </div>
                  ) : backups.length === 0 ? (
                    <div className="alert alert-light border text-center py-4 text-muted">
                      <span style={{ fontSize: '1.8rem' }}>📁</span>
                      <p className="mb-0 mt-2">Aucun fichier archivé actuellement dans la période de 3 mois.</p>
                      <small>Les prochains imports et sauvegardes apparaîtront automatiquement ici.</small>
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th style={{ width: '150px' }}>Catégorie</th>
                            <th>Fichier Original</th>
                            <th style={{ width: '110px' }}>Taille</th>
                            <th style={{ width: '160px' }}>Date Sauvegarde</th>
                            <th style={{ width: '180px' }}>Écrasement Auto</th>
                            <th style={{ width: '120px' }} className="text-end">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {backups.map((b) => {
                            let catBadge = { label: b.category, bg: 'bg-secondary' };
                            if (b.category === 'planning_fi') {
                              catBadge = { label: 'Planning FI', bg: 'bg-primary' };
                            } else if (b.category === 'formation_continue') {
                              catBadge = { label: 'Formation Continue', bg: 'bg-danger' };
                            } else if (b.category === 'visites') {
                              catBadge = { label: 'Relations Entr.', bg: 'bg-success' };
                            } else if (b.category === 'event_media' || b.category === 'events') {
                              catBadge = { label: 'Affiche Événement', bg: 'bg-warning text-dark' };
                            } else if (b.category === 'database' || b.category === 'excel_backup') {
                              catBadge = { label: '📊 Sauvegarde Excel', bg: 'bg-success' };
                            } else if (b.category === 'absences') {
                              catBadge = { label: 'Absences', bg: 'bg-info text-dark' };
                            }

                            const daysRem = b.days_remaining;
                            const badgeColor = daysRem > 30 ? 'bg-success' : daysRem > 10 ? 'bg-warning text-dark' : 'bg-danger';

                            return (
                              <tr key={b.id}>
                                <td>
                                  <span className={`badge ${catBadge.bg}`}>
                                    {catBadge.label}
                                  </span>
                                </td>
                                <td>
                                  <div className="fw-semibold text-truncate" style={{ maxWidth: '320px' }} title={b.original_name}>
                                    📄 {b.original_name}
                                  </div>
                                  <small className="text-muted text-truncate d-block font-monospace" style={{ fontSize: '0.75rem', maxWidth: '320px' }}>
                                    {b.filename}
                                  </small>
                                </td>
                                <td>
                                  <span className="badge bg-light text-dark border">
                                    {b.file_size_human}
                                  </span>
                                </td>
                                <td className="small text-muted">
                                  {b.created_at}
                                </td>
                                <td>
                                  <div className="small fw-semibold">{b.expire_at}</div>
                                  <span className={`badge ${badgeColor} mt-1`} style={{ fontSize: '0.7rem' }}>
                                    ⏳ {daysRem} jour(s) restant(s)
                                  </span>
                                </td>
                                <td className="text-end">
                                  <button
                                    className="btn btn-sm btn-outline-primary"
                                    onClick={() => handleDownloadBackup(b.id, b.original_name)}
                                    title={`Télécharger ${b.original_name}`}
                                  >
                                    ⬇️ Télécharger
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ALERTES (Scolarite & DEE) */}
          {activeTab === 'alertes' && canAccess(['Scolarite', 'DEE']) && (
            <div className="col-12">
              <div className="row g-4">
                <div className="col-md-6">
                  <div className="dash-card p-4 h-100">
                    <div className="card-header-accent" style={{ backgroundColor: '#f39c12' }}></div>
                    <div className="card-body">
                      <h5 className="fw-bold mb-4" style={{ color: '#0B4F6C' }}>Déclarer Retard ou Absence</h5>
                      <form onSubmit={handleRA}>
                        <div className="mb-3">
                          <label className="form-label small fw-bold text-muted mb-1">Type de déclaration *</label>
                          <select className="dash-input w-100 form-select" value={raData.type} onChange={e=>setRaData({...raData, type: e.target.value})}>
                            <option value="ABSENCE">Absence Professeur</option>
                            <option value="RETARD">Retard Professeur</option>
                          </select>
                        </div>

                        {/* Plage de dates pour Absence / Date unique pour Retard */}
                        {raData.type === 'ABSENCE' ? (
                          <div className="row g-2 mb-3">
                            <div className="col-12 col-md-6">
                              <label className="form-label small fw-bold text-muted mb-1">Date de début *</label>
                              <input
                                type="date"
                                className="dash-input w-100 form-control"
                                required
                                value={raData.date_debut}
                                onChange={e => {
                                  const val = e.target.value;
                                  setRaCustomGroup(false);
                                  setRaData(prev => {
                                    const nextEnd = prev.date_fin && prev.date_fin < val ? val : prev.date_fin;
                                    const stillMulti = Boolean(nextEnd && nextEnd > val);
                                    return {
                                      ...prev,
                                      date_debut: val,
                                      date_fin: nextEnd,
                                      heure: stillMulti ? 'Toute la journée' : '',
                                      groupe: stillMulti ? 'Tous les groupes' : ''
                                    };
                                  });
                                }}
                              />
                            </div>
                            <div className="col-12 col-md-6">
                              <label className="form-label small fw-bold text-muted mb-1">
                                Date de fin <span className="text-muted fw-normal">(Optionnel)</span>
                              </label>
                              <input
                                type="date"
                                className="dash-input w-100 form-control"
                                min={raData.date_debut}
                                value={raData.date_fin}
                                onChange={e => {
                                  const val = e.target.value;
                                  setRaCustomGroup(false);
                                  const isNowMulti = Boolean(val && val > raData.date_debut);
                                  setRaData(prev => ({
                                    ...prev,
                                    date_fin: val,
                                    heure: isNowMulti ? 'Toute la journée' : '',
                                    groupe: isNowMulti ? 'Tous les groupes' : ''
                                  }));
                                }}
                                placeholder="Identique au début si 1 jour"
                              />
                            </div>
                            <div className="col-12">
                              <small className="text-muted" style={{ fontSize: '0.74rem' }}>
                                ℹ️ Si l'absence dure plusieurs jours, renseignez la date de fin. L'absence sera appliquée uniquement aux séances programmées du professeur sur cette période.
                              </small>
                            </div>
                          </div>
                        ) : (
                          <div className="mb-3">
                            <label className="form-label small fw-bold text-muted mb-1">Date du retard *</label>
                            <input
                              type="date"
                              className="dash-input w-100 form-control"
                              required
                              value={raData.date_debut}
                              onChange={e => {
                                const val = e.target.value;
                                setRaCustomGroup(false);
                                setRaData(prev => ({ ...prev, date_debut: val, heure: '', groupe: '' }));
                              }}
                            />
                          </div>
                        )}

                        {/* Aperçu clair de la date exacte sélectionnée */}
                        {raData.date_debut && (
                          <div className="mb-3">
                            <div className="p-2 rounded bg-light border small d-flex align-items-center justify-content-between flex-wrap gap-1" style={{ fontSize: '0.78rem' }}>
                              <span>
                                📆 <strong>Date exacte sélectionnée :</strong>{' '}
                                <span className="text-primary fw-bold">
                                  {formatDateWithDay(raData.date_debut)}
                                </span>
                                {raData.type === 'ABSENCE' && raData.date_fin && raData.date_fin !== raData.date_debut && (
                                  <span> au <strong className="text-primary">{formatDateWithDay(raData.date_fin)}</strong></span>
                                )}
                              </span>
                              {raData.type === 'ABSENCE' && raData.date_fin && raData.date_fin !== raData.date_debut && (
                                <span className="badge bg-info text-dark">
                                  Période multi-jours
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="mb-3">
                          <label className="form-label small fw-bold text-muted mb-1">Professeur concerné *</label>
                          {activePeriod.active && activePeriod.professors.length > 0 ? (
                            <select
                              className="dash-input w-100 form-select"
                              required
                              value={raData.prof}
                              onChange={e => {
                                const newProf = e.target.value;
                                const isMulti = Boolean(raData.date_fin && raData.date_fin > raData.date_debut);
                                setRaCustomGroup(false);
                                setRaData(prev => ({
                                  ...prev,
                                  prof: newProf,
                                  heure: isMulti ? 'Toute la journée' : '',
                                  groupe: isMulti ? 'Tous les groupes' : ''
                                }));
                              }}
                            >
                              <option value="">Sélectionner un professeur ({activePeriod.professors.length} programmés)</option>
                              {activePeriod.professors.map(p => (
                                <option key={p} value={p}>{p}</option>
                              ))}
                            </select>
                          ) : (
                            <div className="p-3 rounded border bg-light text-danger small">
                              <strong>⚠️ Aucun planning importé pour la période en cours.</strong>
                              <div className="text-muted mt-1">
                                Importez le planning de la semaine dans l'onglet <strong>Imports Plannings</strong> pour sélectionner les professeurs actifs.
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Horaire / Séance concernée (avec auto-détection des séances du professeur) */}
                        <div className="mb-3">
                          <label className="form-label small fw-bold text-muted mb-1">Horaire / Séance concernée *</label>

                          {profSeancesLoading && (
                            <div className="text-muted small py-1 mb-2 d-flex align-items-center gap-1">
                              <span className="spinner-border spinner-border-sm text-primary" role="status"></span>
                              <span>Recherche des séances programmées du professeur...</span>
                            </div>
                          )}

                          {!profSeancesLoading && raData.prof && raData.date_debut && profSeances.length === 0 && (
                            <div className="p-2 mb-2 rounded border border-warning small" style={{ backgroundColor: '#fffbeb', color: '#92400e', fontSize: '0.78rem' }}>
                              ℹ️ <strong>Aucune séance programmée</strong> pour Prof. {raData.prof} {raData.date_fin && raData.date_fin > raData.date_debut ? `entre le ${formatDateWithDay(raData.date_debut)} et le ${formatDateWithDay(raData.date_fin)}` : `le ${formatDateWithDay(raData.date_debut)}`}.
                            </div>
                          )}

                          {raData.prof && profSeances.length > 0 && (
                            <div className="mb-2 p-2 rounded bg-light border shadow-sm">
                              <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-1">
                                <small className="fw-bold" style={{ color: '#0B4F6C', fontSize: '0.8rem' }}>
                                  📋 {profSeances.length} séance(s) trouvée(s) pour Prof. {raData.prof} :
                                </small>
                                {raData.date_fin && raData.date_fin > raData.date_debut && (
                                  <span className="badge bg-info text-dark" style={{ fontSize: '0.7rem' }}>
                                    📅 Période multi-jours ({seancesByDay.length} jours avec cours)
                                  </span>
                                )}
                              </div>

                              {seancesByDay.length > 1 ? (
                                /* Période multi-jours : Groupement par date avec le jour bien visible */
                                <div className="d-flex flex-column gap-2 mb-2">
                                  {seancesByDay.map(dayGroup => (
                                    <div key={dayGroup.date} className="p-2 bg-white rounded border shadow-xs">
                                      <div className="d-flex align-items-center justify-content-between mb-1 pb-1 border-bottom flex-wrap gap-1">
                                        <span className="badge bg-primary text-white" style={{ fontSize: '0.75rem', padding: '4px 8px' }}>
                                          📅 {dayGroup.dayName ? `${dayGroup.dayName} ` : ''}{dayGroup.date}
                                        </span>
                                        <button
                                          type="button"
                                          className="btn btn-outline-warning btn-sm py-0 px-2 text-dark"
                                          style={{ fontSize: '0.7rem', fontWeight: 600 }}
                                          onClick={() => {
                                            setRaCustomGroup(false);
                                            const dayGrpVal = dayGroup.seances.every(s => s.groupe === dayGroup.seances[0].groupe)
                                              ? dayGroup.seances[0].groupe
                                              : 'Tous les groupes';
                                            setRaData(prev => ({
                                              ...prev,
                                              date_debut: dayGroup.dateIso || prev.date_debut,
                                              date_fin: '',
                                              heure: 'Toute la journée',
                                              groupe: dayGrpVal
                                            }));
                                            setAutoFilledInfo(`Toute la journée du ${dayGroup.dayName ? `${dayGroup.dayName} ` : ''}${dayGroup.date} (${dayGroup.seances.length} séance(s))`);
                                          }}
                                          title={`Appliquer pour toutes les séances du ${dayGroup.date} uniquement`}
                                        >
                                          ☀️ Toute la journée ({dayGroup.dayName || dayGroup.date})
                                        </button>
                                      </div>
                                      <div className="d-flex flex-wrap gap-1 pt-1">
                                        {dayGroup.seances.map(s => {
                                          const isSelected = (raData.heure === s.horaire || raData.heure === s.hd) && 
                                                             raData.groupe === s.groupe &&
                                                             (raData.date_debut === s.date_iso || raData.date_debut === s.date);
                                          return (
                                            <button
                                              key={s.id}
                                              type="button"
                                              className={`btn btn-sm ${isSelected ? 'btn-primary shadow-sm' : 'btn-outline-primary bg-white'} py-1 px-2 text-start`}
                                              style={{ fontSize: '0.75rem' }}
                                              onClick={() => {
                                                setRaCustomGroup(false);
                                                handleHeureSelect(s.horaire, s.groupe, s);
                                              }}
                                              title={`Séance du ${s.day_name} ${s.date} : ${s.module || ''} en salle ${s.salle || ''}`}
                                            >
                                              <span className="badge bg-light text-primary border me-1" style={{ fontSize: '0.68rem' }}>
                                                {s.day_name ? `${s.day_name.slice(0, 3)}. ` : ''}{s.date.slice(0, 5)}
                                              </span>
                                              <strong>🕒 {s.horaire}</strong> — <span>{s.groupe}</span> {s.module ? <small className="opacity-75">({s.module})</small> : ''}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  ))}

                                  <div className="pt-1">
                                    <button
                                      type="button"
                                      className={`btn btn-sm ${raData.heure === 'Toute la journée' && raData.date_fin ? 'btn-warning text-dark fw-bold shadow-sm' : 'btn-outline-warning text-dark bg-white'} py-1 px-3 w-100 text-center`}
                                      style={{ fontSize: '0.78rem' }}
                                      onClick={() => {
                                        setRaCustomGroup(false);
                                        handleHeureSelect('Toute la journée');
                                      }}
                                      title="Appliquer l'alerte à toutes les séances de l'ensemble de la période multi-jours"
                                    >
                                      ☀️ Toute la période ({profSeances.length} séances sur {seancesByDay.length} jours)
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                /* Jour unique : Affichage compact avec mention claire du jour et de la date */
                                <div className="d-flex flex-wrap gap-1">
                                  {profSeances.map(s => {
                                    const isSelected = (raData.heure === s.horaire || raData.heure === s.hd) && raData.groupe === s.groupe;
                                    return (
                                      <button
                                        key={s.id}
                                        type="button"
                                        className={`btn btn-sm ${isSelected ? 'btn-primary shadow-sm' : 'btn-outline-primary bg-white'} py-1 px-2 text-start`}
                                        style={{ fontSize: '0.75rem' }}
                                        onClick={() => {
                                          setRaCustomGroup(false);
                                          handleHeureSelect(s.horaire, s.groupe, s);
                                        }}
                                        title={`Séance du ${s.day_name} ${s.date} : ${s.module || ''} en salle ${s.salle || ''}`}
                                      >
                                        {s.day_name && (
                                          <span className="badge bg-light text-primary border me-1" style={{ fontSize: '0.68rem' }}>
                                            {s.day_name} {s.date.slice(0, 5)}
                                          </span>
                                        )}
                                        <strong>🕒 {s.horaire}</strong> — <span>{s.groupe}</span> {s.module ? <small className="opacity-75">({s.module})</small> : ''}
                                      </button>
                                    );
                                  })}
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${raData.heure === 'Toute la journée' ? 'btn-warning text-dark fw-bold shadow-sm' : 'btn-outline-warning text-dark bg-white'} py-1 px-2`}
                                    style={{ fontSize: '0.75rem' }}
                                    onClick={() => {
                                      setRaCustomGroup(false);
                                      handleHeureSelect('Toute la journée');
                                    }}
                                    title="Appliquer l'alerte à toutes les séances programmées du professeur"
                                  >
                                    ☀️ Toute la journée ({profSeances.length} séance{profSeances.length > 1 ? 's' : ''})
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          <input
                            type="text"
                            className="dash-input w-100"
                            placeholder="Ex: 14:00-15:30 ou 10:00 ou Toute la journée"
                            value={raData.heure}
                            onChange={e => handleHeureSelect(e.target.value)}
                            required
                          />
                          <div className="d-flex gap-1 flex-wrap mt-2">
                            <button
                              type="button"
                              className={`btn btn-sm ${raData.heure === '08:30-10:00' ? 'btn-secondary text-white' : 'btn-outline-secondary'} py-0 px-2 small`}
                              onClick={() => handleHeureSelect('08:30-10:00')}
                            >
                              08:30-10:00
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${raData.heure === '10:15-11:45' ? 'btn-secondary text-white' : 'btn-outline-secondary'} py-0 px-2 small`}
                              onClick={() => handleHeureSelect('10:15-11:45')}
                            >
                              10:15-11:45
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${raData.heure === '14:00-15:30' ? 'btn-secondary text-white' : 'btn-outline-secondary'} py-0 px-2 small`}
                              onClick={() => handleHeureSelect('14:00-15:30')}
                            >
                              14:00-15:30
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${raData.heure === '15:45-17:15' ? 'btn-secondary text-white' : 'btn-outline-secondary'} py-0 px-2 small`}
                              onClick={() => handleHeureSelect('15:45-17:15')}
                            >
                              15:45-17:15
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${raData.heure === 'Toute la journée' ? 'btn-warning text-dark fw-bold' : 'btn-outline-warning text-dark'} py-0 px-2 small fw-semibold`}
                              onClick={() => handleHeureSelect('Toute la journée')}
                              title="S'applique à toutes les séances du professeur"
                            >
                              ☀️ Toute la journée
                            </button>
                          </div>
                          <small className="text-muted d-block mt-1" style={{ fontSize: '0.75rem' }}>
                            💡 Choisissez la séance exacte (le groupe se remplit automatiquement) ou cliquez sur <strong>Toute la journée</strong> pour couvrir toutes les séances.
                          </small>
                        </div>

                        {/* Groupe / Filière concerné(e) (auto-rempli dès sélection date/prof/heure) */}
                        <div className="mb-3">
                          <div className="d-flex justify-content-between align-items-center mb-1">
                            <label className="form-label small fw-bold text-muted mb-0">Groupe / Filière concerné(e) *</label>
                            {autoFilledInfo && (
                              <span className="badge bg-success text-white small" style={{ fontSize: '0.68rem', fontWeight: 600 }}>
                                ✓ Auto-rempli
                              </span>
                            )}
                          </div>

                          {autoFilledInfo && (
                            <div className="p-2 mb-2 rounded border border-success small d-flex align-items-center gap-2" style={{ backgroundColor: '#f0fdf4', color: '#166534', fontSize: '0.76rem' }}>
                              <span>✨</span>
                              <span><strong>Remplissage automatique :</strong> {autoFilledInfo}</span>
                            </div>
                          )}

                          {!raCustomGroup ? (
                            <select 
                              className="dash-input w-100 form-select" 
                              value={raData.groupe} 
                              onChange={e => {
                                if (e.target.value === '__custom__') {
                                  setRaCustomGroup(true);
                                  setRaData({ ...raData, groupe: '' });
                                } else {
                                  setRaData({ ...raData, groupe: e.target.value });
                                }
                              }} 
                              required
                            >
                              <option value="">Sélectionner un groupe ({groupes.length} disponibles)</option>

                              {/* Option 'Tous les groupes' pour toute la journée ou période multi-jours */}
                              <option value="Tous les groupes" style={{ fontWeight: 'bold', color: '#0B4F6C' }}>
                                ☀️ Tous les groupes (toutes les séances du professeur)
                              </option>

                              {/* Si le groupe détecté est spécifique et n'est pas dans la liste standard */}
                              {raData.groupe && raData.groupe !== 'Tous les groupes' && !groupes.includes(raData.groupe) && (
                                <option value={raData.groupe} style={{ fontWeight: 'bold', color: '#15803d' }}>
                                  ✨ {raData.groupe} (Séance du professeur)
                                </option>
                              )}

                              {groupedGroupes.Licence.length > 0 && (
                                <optgroup label="🎓 Cycle Licence">
                                  {groupedGroupes.Licence.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              {groupedGroupes.Ingénieur.length > 0 && (
                                <optgroup label="⚙️ Cycle Ingénieur d'État">
                                  {groupedGroupes.Ingénieur.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              {groupedGroupes.Master.length > 0 && (
                                <optgroup label="🔬 Cycle Master">
                                  {groupedGroupes.Master.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              {groupedGroupes.Autre.length > 0 && (
                                <optgroup label="📚 Autres Formations">
                                  {groupedGroupes.Autre.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              <option value="__custom__">➕ Autre groupe (saisie manuelle)...</option>
                            </select>
                          ) : (
                            <div className="input-group">
                              <input 
                                type="text" 
                                className="dash-input form-control" 
                                placeholder="Nom du groupe personnalisé (ex: ITTI3G1 ou Tous les groupes)" 
                                value={raData.groupe} 
                                onChange={e => setRaData({ ...raData, groupe: e.target.value })} 
                                required 
                              />
                              <button 
                                type="button" 
                                className="btn btn-outline-secondary" 
                                onClick={() => { setRaCustomGroup(false); setRaData({ ...raData, groupe: '' }); }}
                                title="Revenir à la liste déroulante"
                              >
                                📋 Choisir dans la liste
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="mb-4">
                          <input type="text" className="dash-input w-100" placeholder="Motif ou Durée du retard" value={raData.motif} onChange={e=>setRaData({...raData, motif: e.target.value})} required />
                        </div>
                        <button type="submit" className="btn-pistachio w-100">Publier l'alerte</button>
                      </form>
                    </div>
                  </div>
                </div>
                
                <div className="col-md-6">
                  <div className="dash-card p-4 h-100">
                    <div className="card-header-accent" style={{ backgroundColor: '#145a32' }}></div>
                    <div className="card-body">
                      <h5 className="fw-bold mb-4" style={{ color: '#0B4F6C' }}>Changement de salle</h5>
                      <form onSubmit={handleSalle}>
                        <div className="mb-3">
                          {!salleCustomGroup ? (
                            <select 
                              className="dash-input w-100 form-select" 
                              value={salleData.groupe} 
                              onChange={e => {
                                if (e.target.value === '__custom__') {
                                  setSalleCustomGroup(true);
                                  setSalleData({ ...salleData, groupe: '' });
                                } else {
                                  handleGroupeSalleChange(e.target.value);
                                }
                              }} 
                              required
                            >
                              <option value="">Sélectionner le groupe concerné ({groupes.length} disponibles)</option>
                              {groupedGroupes.Licence.length > 0 && (
                                <optgroup label="🎓 Cycle Licence">
                                  {groupedGroupes.Licence.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              {groupedGroupes.Ingénieur.length > 0 && (
                                <optgroup label="⚙️ Cycle Ingénieur d'État">
                                  {groupedGroupes.Ingénieur.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              {groupedGroupes.Master.length > 0 && (
                                <optgroup label="🔬 Cycle Master">
                                  {groupedGroupes.Master.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              {groupedGroupes.Autre.length > 0 && (
                                <optgroup label="📚 Autres Formations">
                                  {groupedGroupes.Autre.map(g => <option key={g} value={g}>{g}</option>)}
                                </optgroup>
                              )}
                              <option value="__custom__">➕ Autre groupe (saisie manuelle)...</option>
                            </select>
                          ) : (
                            <div className="input-group">
                              <input 
                                type="text" 
                                className="dash-input form-control" 
                                placeholder="Nom du groupe personnalisé (ex: ITTI3G1)" 
                                value={salleData.groupe} 
                                onChange={e => handleGroupeSalleChange(e.target.value)} 
                                required 
                              />
                              <button 
                                type="button" 
                                className="btn btn-outline-secondary" 
                                onClick={() => { setSalleCustomGroup(false); setSalleData({ ...salleData, groupe: '' }); }}
                                title="Revenir à la liste déroulante"
                              >
                                📋 Choisir dans la liste
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="mb-3">
                          <input 
                            type="text" 
                            className="dash-input w-100" 
                            placeholder={sallesGroupe.length > 0 ? `Ancienne Salle (détectée : ${sallesGroupe.join(', ')})` : "Ancienne Salle"} 
                            list="anciennes-salles-list"
                            value={salleData.ancienneSalle} 
                            onChange={e => setSalleData({...salleData, ancienneSalle: e.target.value})} 
                            required 
                          />
                          <datalist id="anciennes-salles-list">
                            {sallesGroupe.map(s => <option key={s} value={s} />)}
                          </datalist>
                          {sallesGroupe.length > 0 && (
                            <div className="form-text small text-muted mt-1">
                              📍 Salle(s) programmée(s) : <strong>{sallesGroupe.join(', ')}</strong>
                            </div>
                          )}
                        </div>
                        <div className="mb-4">
                          <input type="text" className="dash-input w-100" placeholder="Nouvelle Salle" value={salleData.nouvelleSalle} onChange={e=>setSalleData({...salleData, nouvelleSalle: e.target.value})} required />
                        </div>
                        <button type="submit" className="btn-premium w-100">Appliquer le changement</button>
                      </form>
                    </div>
                  </div>
                </div>

                {/* Liste des déclarations en cours */}
                <div className="col-12 mt-3">
                  <div className="dash-card p-4">
                    <div className="card-header-accent" style={{ backgroundColor: '#2c3e50' }}></div>
                    <div className="card-body">
                      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                        <div>
                          <h5 className="fw-bold m-0" style={{ color: '#0B4F6C' }}>Alertes & Déclarations de la Semaine</h5>
                          <small className="text-muted">
                            {alertScope === 'all'
                              ? 'Affichage de toutes les alertes des 30 derniers jours (historique récent inclus)'
                              : 'Conserve toutes les alertes de la semaine en cours (se réinitialise automatiquement chaque lundi)'}
                          </small>
                        </div>
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <div className="btn-group btn-group-sm" role="group">
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={alertScope === 'week'
                                ? { backgroundColor: '#0B4F6C', color: '#ffffff', border: '1px solid #0B4F6C', fontWeight: 700 }
                                : { backgroundColor: '#ffffff', color: '#0B4F6C', border: '1px solid #0B4F6C', fontWeight: 600 }}
                              onClick={() => { setAlertScope('week'); setSelectedAlertDate(''); fetchAlertes('week'); }}
                            >
                              📅 Semaine en cours
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={alertScope === 'all'
                                ? { backgroundColor: '#0B4F6C', color: '#ffffff', border: '1px solid #0B4F6C', fontWeight: 700 }
                                : { backgroundColor: '#ffffff', color: '#0B4F6C', border: '1px solid #0B4F6C', fontWeight: 600 }}
                              onClick={() => { setAlertScope('all'); fetchAlertes('all'); }}
                              title="Afficher les alertes jusqu'à un mois en arrière pour vérifier ou réclamer les jours passés"
                            >
                              🗓️ 30 derniers jours
                            </button>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ backgroundColor: '#c3d601', color: '#0B4F6C', border: '1px solid #a4b301', fontWeight: 700 }}
                            onClick={() => fetchAlertes()}
                          >
                            🔄 Rafraîchir
                          </button>
                        </div>
                      </div>

                      {/* Barre de filtres combinés : Filière, Professeur & Date exacte */}
                      <div className="d-flex align-items-center gap-3 mb-4 p-3 bg-light rounded border flex-wrap">
                        {/* Filtre par filière */}
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <span className="small fw-bold text-muted">🏷️ Filière / Cycle :</span>
                          {activePeriod.active && (activePeriod.filieres?.length > 0 || Object.keys(activePeriod.filieres_by_cycle || {}).length > 0) ? (
                            <select
                              className="form-select form-select-sm"
                              style={{ minWidth: '170px', maxWidth: '250px' }}
                              value={selectedFiliere}
                              onChange={e => setSelectedFiliere(e.target.value)}
                            >
                              <option value="">Toutes les filières ({activePeriod.filieres?.length || 0})</option>
                              {activePeriod.filieres_by_cycle?.Licence?.length > 0 && (
                                <optgroup label="🎓 Cycle Licence">
                                  <option value="CYCLE:Licence">Tous les cours Licence ({activePeriod.filieres_by_cycle.Licence.length} filières)</option>
                                  {activePeriod.filieres_by_cycle.Licence.map(f => (
                                    <option key={f} value={f}>&nbsp;&nbsp;↳ {f}</option>
                                  ))}
                                </optgroup>
                              )}
                              {activePeriod.filieres_by_cycle?.Ingénieur?.length > 0 && (
                                <optgroup label="⚙️ Cycle Ingénieur d'État">
                                  <option value="CYCLE:Ingénieur">Tous les cours Ingénieur ({activePeriod.filieres_by_cycle.Ingénieur.length} filières)</option>
                                  {activePeriod.filieres_by_cycle.Ingénieur.map(f => (
                                    <option key={f} value={f}>&nbsp;&nbsp;↳ {f}</option>
                                  ))}
                                </optgroup>
                              )}
                              {activePeriod.filieres_by_cycle?.Master?.length > 0 && (
                                <optgroup label="🔬 Cycle Master">
                                  <option value="CYCLE:Master">Tous les cours Master ({activePeriod.filieres_by_cycle.Master.length} filières)</option>
                                  {activePeriod.filieres_by_cycle.Master.map(f => (
                                    <option key={f} value={f}>&nbsp;&nbsp;↳ {f}</option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                          ) : (
                            <span className="badge bg-secondary">Planning non chargé</span>
                          )}
                        </div>

                        {/* Filtre par professeur */}
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <span className="small fw-bold text-muted">👤 Professeur :</span>
                          <select
                            className="form-select form-select-sm"
                            style={{ minWidth: '170px', maxWidth: '260px' }}
                            value={selectedAlertProf}
                            onChange={e => setSelectedAlertProf(e.target.value)}
                          >
                            <option value="">Tous les profs ({availableAlertProfs.length})</option>
                            {availableAlertProfs.map(item => (
                              <option key={item.prof} value={item.prof}>
                                {item.prof} ({item.count})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Filtre par date exacte */}
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <span className="small fw-bold text-muted">📅 Date exacte :</span>
                          <select
                            className="form-select form-select-sm"
                            style={{ minWidth: '180px', maxWidth: '280px' }}
                            value={selectedAlertDate}
                            onChange={e => setSelectedAlertDate(e.target.value)}
                          >
                            <option value="">Toutes les dates ({availableAlertDates.length} jour{availableAlertDates.length > 1 ? 's' : ''})</option>
                            {availableAlertDates.map(item => (
                              <option key={item.date} value={item.date}>
                                {item.label} ({item.count} alerte{item.count > 1 ? 's' : ''})
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Bouton Réinitialiser */}
                        {(selectedFiliere || selectedAlertDate || selectedAlertProf) && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => { setSelectedFiliere(''); setSelectedAlertDate(''); setSelectedAlertProf(''); }}
                          >
                            ✕ Réinitialiser filtres
                          </button>
                        )}

                        {/* Badges filtres actifs */}
                        <div className="ms-auto d-flex gap-1 flex-wrap">
                          {selectedFiliere && (
                            <span className="badge bg-primary">
                              {selectedFiliere.startsWith('CYCLE:')
                                ? `Cycle : ${selectedFiliere.split(':')[1]}`
                                : `Filière : ${selectedFiliere}`}
                            </span>
                          )}
                          {selectedAlertProf && (
                            <span className="badge bg-dark">
                              👤 {selectedAlertProf}
                            </span>
                          )}
                          {selectedAlertDate && (
                            <span className="badge bg-info text-dark">
                              📅 {formatDateWithDay(selectedAlertDate)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="dash-alertes-grid">
                        {/* Retards */}
                        <div>
                          <h6 className="fw-bold text-warning mb-3">
                            ⏱️ Retards Professeurs ({activeAlertes.retards.filter(matchesAlertFilter).length})
                          </h6>
                          {activeAlertes.retards.filter(matchesAlertFilter).length === 0 ? (
                            <p className="text-muted small">
                              Aucun retard déclaré {selectedFiliere ? `pour ${selectedFiliere}` : ''} {selectedAlertDate ? `le ${selectedAlertDate}` : ''}
                            </p>
                          ) : (
                            <ul className="list-group list-group-flush">
                              {activeAlertes.retards
                                .filter(matchesAlertFilter)
                                .map(r => (
                                <li key={r.id} className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2 px-0 py-2 border-bottom">
                                  <div className="text-break me-2">
                                    <span className="fw-bold">{r.prof}</span> <span className="badge bg-secondary ms-1">{r.groupe}</span>
                                    <div className="text-muted small mt-1">
                                      <span className="badge bg-warning-subtle text-dark border border-warning me-1 fw-bold" style={{ fontSize: '0.78rem' }}>
                                        📅 {r.date_formatted || formatDateWithDay(r.date)}
                                      </span>
                                      Heure: <strong>{r.heure_prevue}</strong> • Retard: {r.duree_retard || 'Non précisé'}
                                    </div>
                                  </div>
                                  <button className="btn btn-sm btn-outline-danger flex-shrink-0" onClick={() => handleDeleteRetard(r.id)}>Supprimer</button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {/* Absences */}
                        <div>
                          <h6 className="fw-bold text-danger mb-3">
                            🚫 Absences Professeurs ({activeAlertes.absences.filter(matchesAlertFilter).length})
                          </h6>
                          {activeAlertes.absences.filter(matchesAlertFilter).length === 0 ? (
                            <p className="text-muted small">
                              Aucune absence déclarée {selectedFiliere ? `pour ${selectedFiliere}` : ''} {selectedAlertDate ? `le ${selectedAlertDate}` : ''}
                            </p>
                          ) : (
                            <ul className="list-group list-group-flush">
                              {activeAlertes.absences
                                .filter(matchesAlertFilter)
                                .map(a => (
                                <li key={a.id} className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2 px-0 py-2 border-bottom">
                                  <div className="text-break me-2">
                                    <span className="fw-bold">{a.prof}</span> <span className="badge bg-secondary ms-1">{a.groupe}</span>
                                    <div className="text-muted small mt-1">
                                      {/* Date EXACTE bien mise en valeur */}
                                      <span className="badge bg-danger text-white me-1 fw-bold" style={{ fontSize: '0.8rem' }}>
                                        📅 {a.date_formatted || formatDateWithDay(a.date)}
                                      </span>
                                      {/* Mention de la période si multi-jours sans écraser la date du jour */}
                                      {a.is_multi_day && (
                                        <span className="badge bg-danger-subtle text-danger border border-danger-subtle me-1" style={{ fontSize: '0.72rem' }} title={`Déclaré pour la période du ${a.periode_debut || a.date} au ${a.date_fin}`}>
                                          🔗 Période : {a.periode_debut ? `${a.periode_debut} ➔ ${a.date_fin}` : `jusqu'au ${a.date_fin}`}
                                        </span>
                                      )}
                                      Heure: <strong>{a.heure}</strong> • Motif: {a.motif || 'Non précisé'}
                                    </div>
                                  </div>
                                  <div className="d-flex gap-1 flex-shrink-0">
                                    <button 
                                      className="btn btn-sm btn-outline-danger" 
                                      onClick={() => handleDeleteAbsence(a.id, false)}
                                      title="Supprimer l'absence pour ce jour précis uniquement"
                                    >
                                      Supprimer ce jour
                                    </button>
                                    {a.is_multi_day && (
                                      <button 
                                        className="btn btn-sm btn-outline-secondary" 
                                        onClick={() => handleDeleteAbsence(a.id, true)}
                                        title="Supprimer toute la période multi-jours pour ce professeur"
                                        style={{ fontSize: '0.72rem' }}
                                      >
                                        Toute la période
                                      </button>
                                    )}
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {/* Changements de Salle */}
                        <div>
                          <h6 className="fw-bold mb-3" style={{ color: '#145a32' }}>
                            📍 Changements de Salle ({activeAlertes.salles.filter(matchesAlertFilter).length})
                          </h6>
                          {activeAlertes.salles.filter(matchesAlertFilter).length === 0 ? (
                            <p className="text-muted small">
                              Aucun changement de salle {selectedFiliere ? `pour ${selectedFiliere}` : ''} {selectedAlertDate ? `le ${selectedAlertDate}` : ''}
                            </p>
                          ) : (
                            <ul className="list-group list-group-flush">
                              {activeAlertes.salles
                                .filter(matchesAlertFilter)
                                .map(s => (
                                <li key={s.id} className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2 px-0 py-2 border-bottom">
                                  <div className="text-break me-2">
                                    <span className="badge me-1" style={{ backgroundColor: '#145a32', color: '#ffffff' }}>{s.groupe}</span>
                                    <span className="badge bg-light text-dark border me-1 small">
                                      📅 {s.date_formatted || formatDateWithDay(s.date)}
                                    </span>
                                    <span className="text-decoration-line-through text-muted small">{s.ancienne_salle || s.ancienneSalle}</span>
                                    <span className="mx-1">➔</span>
                                    <span className="fw-bold" style={{ color: '#145a32' }}>{s.nouvelle_salle || s.nouvelleSalle}</span>
                                  </div>
                                  <button className="btn btn-sm btn-outline-danger flex-shrink-0" onClick={() => handleDeleteSalle(s.id)}>Annuler</button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUIVI DES PRÉSENCES HEBDOMADAIRES DES PROFESSEURS (Feuille Seule / Onglet Dédié) */}
          {activeTab === 'presences' && canAccess(['Scolarite', 'DEE']) && (
            <div className="col-12">
              <div className="dash-card p-4">
                <div className="card-header-accent" style={{ backgroundColor: '#0B4F6C' }}></div>
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                    <div>
                      <h4 className="fw-bold mb-1" style={{ color: '#0B4F6C' }}>
                        👨‍🏫 Suivi des Présences Hebdomadaires des Professeurs
                      </h4>
                      <p className="text-muted small mb-0">
                        Comparaison automatique du planning prévu (Excel importé) vs Absences, Retards et Annulations déclarés.
                        {attendanceData?.period?.start && attendanceData?.period?.end
                          ? ` • Période analysée : du ${attendanceData.period.start} au ${attendanceData.period.end}`
                          : (activePeriod.period_start && activePeriod.period_end ? ` • Période active : du ${activePeriod.period_start} au ${activePeriod.period_end}` : '')}
                      </p>
                    </div>
                    <div className="d-flex gap-2 flex-wrap">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-success d-flex align-items-center gap-1 shadow-sm"
                        onClick={handleExportJournal}
                        disabled={exportingJournal}
                        title="Télécharger le Journal Final multi-feuilles (.xlsx)"
                      >
                        <span>📊</span>
                        <span>{exportingJournal ? 'Export...' : 'Exporter le Journal Final (.xlsx)'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
                        onClick={() => fetchAttendance(attendanceSearch, selectedFiliere, attendanceDateStart, attendanceDateEnd)}
                        title="Actualiser les données de présence"
                      >
                        <span>🔄</span>
                        <span>Actualiser</span>
                      </button>
                    </div>
                  </div>

                  {/* Section des Filtres de Dates et Recherche */}
                  <div className="p-3 mb-4 rounded border bg-light shadow-sm">
                    {/* Ligne 1 : Filtre par Période (Date Début & Date Fin) */}
                    <div className="row g-2 align-items-end mb-2">
                      <div className="col-12 col-sm-6 col-md-3">
                        <label className="form-label small fw-bold mb-1" style={{ color: '#0B4F6C' }}>
                          📅 Date début :
                        </label>
                        <input
                          type="date"
                          className="dash-input form-control form-control-sm"
                          value={attendanceDateStart}
                          onChange={e => {
                            const newStart = e.target.value;
                            setAttendanceDateStart(newStart);
                            fetchAttendance(attendanceSearch, selectedFiliere, newStart, attendanceDateEnd);
                          }}
                        />
                      </div>
                      <div className="col-12 col-sm-6 col-md-3">
                        <label className="form-label small fw-bold mb-1" style={{ color: '#0B4F6C' }}>
                          📅 Date fin :
                        </label>
                        <input
                          type="date"
                          className="dash-input form-control form-control-sm"
                          value={attendanceDateEnd}
                          onChange={e => {
                            const newEnd = e.target.value;
                            setAttendanceDateEnd(newEnd);
                            fetchAttendance(attendanceSearch, selectedFiliere, attendanceDateStart, newEnd);
                          }}
                        />
                      </div>
                      <div className="col-12 col-md-6 d-flex gap-2 flex-wrap align-items-center">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary fw-bold px-3 d-flex align-items-center gap-1 shadow-sm"
                          onClick={() => fetchAttendance(attendanceSearch, selectedFiliere, attendanceDateStart, attendanceDateEnd)}
                          title="Appliquer immédiatement les filtres de dates"
                        >
                          <span>🔍</span>
                          <span>Filtrer</span>
                        </button>
                        {activePeriod.period_start && activePeriod.period_end && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => {
                              const s = toInputDate(activePeriod.period_start);
                              const en = toInputDate(activePeriod.period_end);
                              setAttendanceDateStart(s);
                              setAttendanceDateEnd(en);
                              fetchAttendance(attendanceSearch, selectedFiliere, s, en);
                            }}
                            title={`Appliquer la période du planning : ${activePeriod.period_start} au ${activePeriod.period_end}`}
                          >
                            📅 Période active ({activePeriod.period_start} - {activePeriod.period_end})
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            const todayIso = getTodayIso();
                            const last30 = getLast30DaysIso();
                            setAttendanceDateStart(last30);
                            setAttendanceDateEnd(todayIso);
                            fetchAttendance(attendanceSearch, selectedFiliere, last30, todayIso);
                          }}
                          title="Consulter les séances et présences des 30 derniers jours (1 mois)"
                        >
                          🗓️ 30 derniers jours (1 mois)
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            const { start, end } = getPreviousMonthRangeIso();
                            setAttendanceDateStart(start);
                            setAttendanceDateEnd(end);
                            fetchAttendance(attendanceSearch, selectedFiliere, start, end);
                          }}
                          title="Consulter le mois précédent complet"
                        >
                          ⏮️ Mois précédent
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            const todayIso = getTodayIso();
                            setAttendanceDateStart(todayIso);
                            setAttendanceDateEnd(todayIso);
                            fetchAttendance(attendanceSearch, selectedFiliere, todayIso, todayIso);
                          }}
                          title="Filtrer uniquement sur la journée d'aujourd'hui"
                        >
                          Aujourd'hui
                        </button>
                        {(attendanceDateStart || attendanceDateEnd) && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => {
                              setAttendanceDateStart('');
                              setAttendanceDateEnd('');
                              fetchAttendance(attendanceSearch, selectedFiliere, '', '');
                            }}
                            title="Réinitialiser les dates et tout afficher"
                          >
                            ✕ Tout afficher
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Badge récapitulatif de la plage affichée */}
                    <div className="d-flex align-items-center justify-content-between pt-1 pb-1">
                      <div className="small">
                        {attendanceLoading ? (
                          <span className="text-primary fw-semibold">
                            <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                            Recherche des présences en cours...
                          </span>
                        ) : attendanceData?.period?.start ? (
                          <span>
                            <span className="fw-bold text-dark">Période affichée :</span>{' '}
                            <span className="badge bg-primary-subtle text-primary border border-primary-subtle px-2 py-1">
                              📅 Du {attendanceData.period.start} au {attendanceData.period.end}
                            </span>
                            <span className="ms-2 text-muted">
                              ({attendanceData.total_professors || 0} enseignant{(attendanceData.total_professors || 0) > 1 ? 's' : ''} trouvé{(attendanceData.total_professors || 0) > 1 ? 's' : ''})
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted">Sélectionnez une date ou une période pour filtrer l'historique des séances</span>
                        )}
                      </div>
                    </div>

                    <hr className="my-2 border-secondary-subtle" />

                    {/* Ligne 2 : Recherche Enseignants & Filtre Filière */}
                    <div className="row g-2 align-items-end mt-1">
                      <div className="col-12 col-md-4">
                        <label className="form-label small fw-semibold text-muted mb-1">Recherche par professeur :</label>
                        <div className="input-group input-group-sm">
                          <span className="input-group-text bg-white border-end-0">🔍</span>
                          <input
                            type="text"
                            className="dash-input form-control border-start-0"
                            placeholder="Nom du professeur (ex: OUBAD, AZHAR...)"
                            value={attendanceSearch}
                            onChange={e => setAttendanceSearch(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                fetchAttendance(attendanceSearch, selectedFiliere, attendanceDateStart, attendanceDateEnd);
                              }
                            }}
                          />
                          {attendanceSearch && (
                            <button
                              className="btn btn-outline-secondary"
                              type="button"
                              onClick={() => {
                                setAttendanceSearch('');
                                fetchAttendance('', selectedFiliere, attendanceDateStart, attendanceDateEnd);
                              }}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>

                      {activePeriod.professors && activePeriod.professors.length > 0 && (
                        <div className="col-12 col-md-3">
                          <label className="form-label small fw-semibold text-muted mb-1">Sélection rapide :</label>
                          <select
                            className="form-select form-select-sm"
                            value={attendanceSearch}
                            onChange={e => {
                              setAttendanceSearch(e.target.value);
                              fetchAttendance(e.target.value, selectedFiliere, attendanceDateStart, attendanceDateEnd);
                            }}
                          >
                            <option value="">Tous les professeurs ({activePeriod.professors.length})...</option>
                            {activePeriod.professors.map(p => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </select>
                        </div>
                      )}

                      {((activePeriod.filieres && activePeriod.filieres.length > 0) || Object.keys(activePeriod.filieres_by_cycle || {}).length > 0) && (
                        <div className="col-12 col-md-3">
                          <label className="form-label small fw-semibold text-muted mb-1">Filtrer par filière / cycle :</label>
                          <select
                            className="form-select form-select-sm"
                            value={selectedFiliere}
                            onChange={e => {
                              setSelectedFiliere(e.target.value);
                              fetchAttendance(attendanceSearch, e.target.value, attendanceDateStart, attendanceDateEnd);
                            }}
                          >
                            <option value="">Toutes les filières ({activePeriod.filieres?.length || 0})</option>
                            {activePeriod.filieres_by_cycle?.Licence?.length > 0 && (
                              <optgroup label="🎓 Cycle Licence">
                                <option value="CYCLE:Licence">Tous les cours Licence ({activePeriod.filieres_by_cycle.Licence.length} filières)</option>
                                {activePeriod.filieres_by_cycle.Licence.map(f => (
                                  <option key={f} value={f}>&nbsp;&nbsp;↳ {f}</option>
                                ))}
                              </optgroup>
                            )}
                            {activePeriod.filieres_by_cycle?.Ingénieur?.length > 0 && (
                              <optgroup label="⚙️ Cycle Ingénieur d'État">
                                <option value="CYCLE:Ingénieur">Tous les cours Ingénieur ({activePeriod.filieres_by_cycle.Ingénieur.length} filières)</option>
                                {activePeriod.filieres_by_cycle.Ingénieur.map(f => (
                                  <option key={f} value={f}>&nbsp;&nbsp;↳ {f}</option>
                                ))}
                              </optgroup>
                            )}
                            {activePeriod.filieres_by_cycle?.Master?.length > 0 && (
                              <optgroup label="🔬 Cycle Master">
                                <option value="CYCLE:Master">Tous les cours Master ({activePeriod.filieres_by_cycle.Master.length} filières)</option>
                                {activePeriod.filieres_by_cycle.Master.map(f => (
                                  <option key={f} value={f}>&nbsp;&nbsp;↳ {f}</option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>
                      )}

                      <div className="col-12 col-md-2 d-flex align-items-end">
                        <button
                          type="button"
                          className="btn-pistachio w-100 py-1"
                          onClick={() => fetchAttendance(attendanceSearch, selectedFiliere, attendanceDateStart, attendanceDateEnd)}
                        >
                          Rechercher
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Résultats du suivi hebdomadaire */}
                  {attendanceLoading ? (
                    <div className="text-center py-5 text-muted">
                      <div className="spinner-border text-primary me-2" role="status"></div>
                      <div className="mt-2">Chargement du récapitulatif des présences...</div>
                    </div>
                  ) : attendanceData && attendanceData.professors && attendanceData.professors.length > 0 ? (
                    <div className="d-flex flex-column gap-3">
                      {attendanceData.professors.map((p, idx) => (
                        <div key={idx} className="p-3 border rounded bg-light shadow-sm">
                          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
                            <div>
                              <h5 className="fw-bold mb-1" style={{ color: '#0B4F6C' }}>
                                👨‍🏫 {p.prof}
                              </h5>
                              <div className="badge bg-primary text-wrap text-start p-2 fs-6 mt-1 shadow-sm">
                                {p.summary_text}
                              </div>
                            </div>
                            <div className="d-flex gap-2 align-items-center flex-wrap">
                              <span className="badge bg-secondary p-2">{p.total_sessions} séance(s)</span>
                              <span className="badge bg-success p-2">{p.presents} Présent(s)</span>
                              {p.absents > 0 && <span className="badge bg-danger p-2">{p.absents} Absent(s)</span>}
                              {p.retards > 0 && <span className="badge bg-warning text-dark p-2">{p.retards} Retard(s)</span>}
                              {p.annules > 0 && <span className="badge bg-dark p-2">{p.annules} Annulé(s)</span>}
                            </div>
                          </div>

                          {/* Détail jour par jour */}
                          <div className="table-responsive mt-3 bg-white rounded border">
                            <table className="table table-sm table-hover align-middle mb-0">
                              <thead className="table-light">
                                <tr>
                                  <th>Jour / Date</th>
                                  <th>Horaire</th>
                                  <th>Groupe / Filière</th>
                                  <th>Module</th>
                                  <th>Salle</th>
                                  <th>Statut</th>
                                  <th>Détail / Motif</th>
                                </tr>
                              </thead>
                              <tbody>
                                {p.sessions.map((sess, sIdx) => (
                                  <tr key={sIdx}>
                                    <td className="fw-semibold">
                                      {sess.day_name} <small className="text-muted">({sess.date})</small>
                                    </td>
                                    <td>{sess.horaire}</td>
                                    <td>
                                      <span className="badge bg-light text-dark border me-1">{sess.groupe}</span>
                                      {sess.filieres.map(f => (
                                        <span key={f} className="badge bg-secondary me-1">{f}</span>
                                      ))}
                                    </td>
                                    <td>{sess.module}</td>
                                    <td>{sess.salle}</td>
                                    <td>
                                      <span className={`badge ${
                                        sess.status === 'Présent' ? 'bg-success' :
                                        sess.status === 'Absent' ? 'bg-danger' :
                                        sess.status === 'En retard' ? 'bg-warning text-dark' :
                                        'bg-dark'
                                      }`}>
                                        {sess.status}
                                      </span>
                                    </td>
                                    <td className="small text-muted">{sess.details || '-'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : attendanceData ? (
                    <div className="alert alert-light border text-center py-4 text-muted">
                      <span style={{ fontSize: '1.8rem' }}>🔍</span>
                      <p className="mb-0 mt-2">Aucun professeur ne correspond à la recherche "{attendanceSearch}".</p>
                      <small>Essayez un autre nom ou laissez vide pour voir tous les professeurs.</small>
                    </div>
                  ) : (
                    <div className="alert alert-light border text-center py-5 text-muted">
                      <span style={{ fontSize: '2rem' }}>👨‍🏫</span>
                      <h6 className="mt-3 fw-bold text-dark">Suivi des Présences Hebdomadaires</h6>
                      <p className="mb-0">Entrez le nom d'un professeur ou cliquez sur "Rechercher" pour afficher le récapitulatif jour par jour de la semaine.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ÉVÉNEMENTS (DEE & DRE) */}
          {activeTab === 'evenements' && canAccess(['DEE', 'DRE']) && (
            <div className="col-12">
              <div className="dash-card p-4 mb-4">
                <div className="card-header-accent" style={{ backgroundColor: '#c3d601' }}></div>
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                    <h5 className="fw-bold mb-0" style={{ color: '#0B4F6C' }}>Créer un événement / Affiche d'accueil</h5>
                    <span className="badge bg-light text-muted border">Bandeau défilant ou Fiche plein écran</span>
                  </div>
                  <form onSubmit={handleEvent} className="row g-3 mb-4">
                    <div className="col-12 col-md-6">
                      <label className="form-label small fw-bold text-muted mb-1">Titre de l'événement *</label>
                      <input type="text" className="dash-input w-100" placeholder="Ex: Cérémonie d'accueil des invités" required value={eventData.titre} onChange={e=>setEventData({...eventData, titre: e.target.value})}/>
                    </div>
                    <div className="col-12 col-sm-6 col-md-3">
                      <label className="form-label small fw-bold text-muted mb-1">Date de début *</label>
                      <input type="date" className="dash-input w-100" required value={eventData.date} onChange={e=>setEventData({...eventData, date: e.target.value})}/>
                    </div>
                    <div className="col-12 col-sm-6 col-md-3">
                      <label className="form-label small fw-bold text-muted mb-1">Date de fin (Optionnel)</label>
                      <input type="date" className="dash-input w-100" value={eventData.date_fin} onChange={e=>setEventData({...eventData, date_fin: e.target.value})}/>
                      <small className="text-muted d-block mt-1">Masquage automatique dès expiration.</small>
                    </div>
                    <div className="col-12 col-sm-6 col-md-3">
                      <label className="form-label small fw-bold text-muted mb-1">Heure de début (Optionnel)</label>
                      <input type="time" className="dash-input w-100" value={eventData.heure_debut} onChange={e=>setEventData({...eventData, heure_debut: e.target.value})}/>
                    </div>
                    <div className="col-12 col-sm-6 col-md-3">
                      <label className="form-label small fw-bold text-muted mb-1">Durée affichage TV (sec)</label>
                      <input type="number" min="3" max="300" className="dash-input w-100" value={eventData.duree_affichage_sec} onChange={e=>setEventData({...eventData, duree_affichage_sec: Number(e.target.value) || 10})}/>
                    </div>
                    <div className="col-12 col-md-12">
                      <label className="form-label small fw-bold text-muted mb-1">Lieu (Optionnel)</label>
                      <input type="text" className="dash-input w-100" placeholder="Ex: Grand Amphi, Salle de Conférence..." value={eventData.lieu} onChange={e=>setEventData({...eventData, lieu: e.target.value})}/>
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="form-label small fw-bold text-muted mb-1">
                        📄 Fiche d'événement / Affiche d'accueil (Image ou PDF)
                      </label>
                      <input
                        ref={eventFileInputRef}
                        type="file"
                        className="dash-input w-100"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={e => setEventFile(e.target.files[0] || null)}
                      />
                      <small className="text-muted d-block mt-1">Convertit automatiquement les PDF en image HD pour l'écran TV.</small>
                    </div>

                    {eventFile && (
                      <>
                        <div className="col-12 col-md-6">
                          <label className="form-label small fw-bold text-muted mb-1">
                            📺 Mode de diffusion sur l'écran du Hall
                          </label>
                          <select
                            className="dash-input w-100"
                            value={eventData.mode_affichage}
                            onChange={e => setEventData({...eventData, mode_affichage: e.target.value})}
                          >
                            <option value="rotation">🔄 Dans la rotation (défile avec les cours)</option>
                            <option value="fige">📌 Figé toute la journée (Accueil exclusif)</option>
                          </select>
                        </div>

                        <div className="col-12 col-md-6 d-flex align-items-center">
                          <div className="form-check p-2 bg-light rounded border w-100 mt-md-4">
                            <input
                              className="form-check-input ms-1 me-2"
                              type="checkbox"
                              id="forceActiveCheck"
                              checked={eventData.force_active}
                              onChange={e => setEventData({...eventData, force_active: e.target.checked})}
                            />
                            <label className="form-check-label small fw-semibold text-dark" htmlFor="forceActiveCheck">
                              ⚡ Forcer l'affichage immédiat aujourd'hui (sans attendre le jour J)
                            </label>
                          </div>
                        </div>
                      </>
                    )}

                    <div className="col-12 text-end mt-4">
                      <button type="submit" className="btn-premium px-4 py-2">
                        {eventFile ? "Enregistrer l'événement & l'Affiche" : "Ajouter l'événement"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
              
              <div className="dash-card p-4">
                <div className="card-body">
                  <EventList key={eventListKey} />
                </div>
              </div>
            </div>
          )}

          {/* FC */}
          {activeTab === 'fc' && canAccess(['FC']) && (
            <div className="col-12">
              <div className="dash-card p-4">
                <div className="card-header-accent" style={{ backgroundColor: '#e74c3c' }}></div>
                <div className="card-body">
                  <h4 className="fw-bold mb-4" style={{ color: '#0B4F6C' }}>Formation Continue</h4>
                  <ImportCSV 
                    endpoint="/dashboard/import-append" 
                    typeParam="formation_continue" 
                    title="Importer le Planning FC" 
                    onSuccess={fetchBackups}
                  />
                </div>
              </div>
            </div>
          )}

          {/* RE (Relations Entreprises) */}
          {activeTab === 're' && canAccess(['DRE']) && (
            <div className="col-12">
              <div className="dash-card p-4">
                <div className="card-header-accent" style={{ backgroundColor: '#9b59b6' }}></div>
                <div className="card-body">
                  <h4 className="fw-bold mb-4" style={{ color: '#0B4F6C' }}>Relations Entreprises (Visites)</h4>
                  <ImportCSV 
                    endpoint="/dashboard/import-append" 
                    typeParam="visites" 
                    title="Importer le Planning RE" 
                    onSuccess={fetchBackups}
                  />
                </div>
              </div>
            </div>
          )}

          {/* JOURNAL D'ACTIONS (Admin) */}
          {activeTab === 'journal' && user.role === 'Admin' && (
            <div className="col-12">
              <div className="dash-card p-4 position-relative">
                <div className="card-header-accent" style={{ backgroundColor: '#2c3e50' }}></div>
                <div className="card-body">
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                    <div>
                      <h4 className="fw-bold mb-1" style={{ color: '#0B4F6C' }}>Journal d'actions & d'Audit</h4>
                      <p className="text-muted small mb-0">Historique des opérations effectuées sur la plateforme</p>
                    </div>
                    <div className="d-flex gap-2">
                      <input
                        type="text"
                        className="dash-input flex-grow-1"
                        style={{ maxWidth: '320px', minWidth: '160px', padding: '6px 12px' }}
                        placeholder="Filtrer les actions..."
                        value={logFilter}
                        onChange={(e) => setLogFilter(e.target.value)}
                      />
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={fetchJournal}>
                        🔄 Rafraîchir
                      </button>
                    </div>
                  </div>

                  <div className="table-responsive" style={{ maxHeight: '550px', overflowY: 'auto' }}>
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light sticky-top">
                        <tr>
                          <th style={{ width: '160px' }}>Date & Heure</th>
                          <th style={{ width: '140px' }}>Utilisateur</th>
                          <th style={{ width: '110px' }}>Rôle</th>
                          <th style={{ width: '220px' }}>Action</th>
                          <th>Détails</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs
                          .filter((l) => {
                            if (!logFilter) return true;
                            const term = logFilter.toLowerCase();
                            return (
                              (l.user || '').toLowerCase().includes(term) ||
                              (l.action || '').toLowerCase().includes(term) ||
                              (l.details || '').toLowerCase().includes(term) ||
                              (l.role || '').toLowerCase().includes(term)
                            );
                          })
                          .map((l) => (
                            <tr key={l.id}>
                              <td className="small text-muted">{l.timestamp}</td>
                              <td className="fw-bold">{l.user}</td>
                              <td>
                                <span className="badge bg-secondary">{l.role}</span>
                              </td>
                              <td className="fw-semibold" style={{ color: '#0B4F6C' }}>{l.action}</td>
                              <td className="small text-muted">{l.details}</td>
                            </tr>
                          ))}
                        {logs.length === 0 && (
                          <tr>
                            <td colSpan="5" className="text-center py-4 text-muted">
                              Aucune action enregistrée pour le moment.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          </div>
        </div>
      </main>
    </div>
  );
};

export default DashboardHome;
