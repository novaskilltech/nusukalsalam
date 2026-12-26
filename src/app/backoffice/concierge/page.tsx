'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
    Users, Plus, Search, User, CreditCard, 
    FileCheck, ShieldAlert, ArrowRight, Loader2, 
    CheckCircle, XCircle, Clock, CheckCircle2, Check, FileText,
    DollarSign, BookOpen, Plane, Upload, Brain, Edit, Hotel, Trash2, Eye,
    Mail, Phone, MessageCircle, Key, Copy, Sparkles, MapPin, Receipt,
    FileCode, FileSpreadsheet, Download
} from 'lucide-react';
import { 
    getPilgrimsList, createPilgrim, updateVisaStatus, uploadVisaDocument,
    deletePilgrimAction,
    addPayment, getPilgrimPayments, getGroups, updatePayment, deletePayment,
    getPendingPaymentsAction, approvePaymentAction, rejectPaymentAction, getPaymentProofSignedUrlAction,
    getRegistrationRequests, approveRegistrationRequest, rejectRegistrationRequest,
    extractFlightTicketOCR, extractFlightTicketFromText, saveIndividualFlightInfo, updatePilgrimPackagePrice,
    linkFamilyMember, unlinkFamilyMember, updatePilgrimAction,
    getAvailableFlightsAndHotels, saveIndividualHotelInfo,
    exportAllPilgrimsDataAction
} from '@/lib/actions/concierge';
import { getAdminOnboardingPasscodeAction } from '@/lib/actions/onboarding';
import { updateAgencyOnboardingPasscode } from '@/lib/actions/agency';
import { getPilgrimDocuments, deleteDocumentAction } from '@/lib/actions/documents';
import { getAssistanceRequestsAction, resolveAssistanceRequestAction } from '@/lib/actions/logistics';
import { getWhatsAppUrl, formatDisplayPhone } from '@/lib/utils/phone';

export default function ConciergeDashboard() {
    const [pilgrims, setPilgrims] = useState<any[]>([]);
    const [allPilgrims, setAllPilgrims] = useState<any[]>([]);
    const [groups, setGroups] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedPilgrim, setSelectedPilgrim] = useState<any>(null);
    const [payments, setPayments] = useState<any[]>([]);
    const [pilgrimDocs, setPilgrimDocs] = useState<any[]>([]);
    
    // Flight & Baggage Form State
    const [flights, setFlights] = useState<any[]>([
        { flight_number: '', airline: '', departure_airport: '', arrival_airport: '', departure_time: '', arrival_time: '' }
    ]);
    const [pnr, setPnr] = useState<string>('');
    const [baggageSoute, setBaggageSoute] = useState<string>('');
    const [baggageCabine, setBaggageCabine] = useState<string>('');
    const [baggageMain, setBaggageMain] = useState<string>('');

    // AI Assistant Flight State
    const [ocrLoading, setOcrLoading] = useState(false);
    const [textToParse, setTextToParse] = useState('');
    const [textLoading, setTextLoading] = useState(false);
    const [showTextAiArea, setShowTextAiArea] = useState(false);
    
    // Family Link State
    const [familySearchText, setFamilySearchText] = useState('');
    const [selectedFamilyMemberId, setSelectedFamilyMemberId] = useState('');

    // Stays / Hotels Form State
    const [dbHotels, setDbHotels] = useState<any[]>([]);
    const [makkahHotelId, setMakkahHotelId] = useState<string>('');
    const [madinahHotelId, setMadinahHotelId] = useState<string>('');
    const [availableFlights, setAvailableFlights] = useState<any[]>([]);
    
    // Tab active view
    const [activeView, setActiveView] = useState<'pilgrims' | 'archived' | 'requests' | 'urgences' | 'payments'>('pilgrims');
    const [requests, setRequests] = useState<any[]>([]);
    const [assistanceRequests, setAssistanceRequests] = useState<any[]>([]);
    const [pendingPayments, setPendingPayments] = useState<any[]>([]);
    const [showRejectPaymentModal, setShowRejectPaymentModal] = useState(false);
    const [rejectingPayment, setRejectingPayment] = useState<any>(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [paymentActionLoading, setPaymentActionLoading] = useState<string | null>(null);
    const [viewingProofId, setViewingProofId] = useState<string | null>(null);
    const [selectedRequest, setSelectedRequest] = useState<any>(null);
    const [showApproveModal, setShowApproveModal] = useState(false);
    const [approveForm, setApproveForm] = useState({
        groupId: ''
    });

    // Portail Auto-Inscription Passcode State
    const [onboardingPasscode, setOnboardingPasscode] = useState('OMRA2026');
    const [isSavingPasscode, setIsSavingPasscode] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [quickAssignGroupId, setQuickAssignGroupId] = useState('');
    const [exportingType, setExportingType] = useState<'json' | 'csv' | null>(null);

    // Filters
    const [search, setSearch] = useState('');
    const [groupFilter, setGroupFilter] = useState('');
    const [visaFilter, setVisaFilter] = useState('');

    // Modals
    const [showAddModal, setShowAddModal] = useState(false);
    const [addForm, setAddForm] = useState({
        firstName: '',
        familyName: '',
        email: '',
        gender: 'M' as 'M' | 'F',
        groupId: '',
        flightId: '',
        requestedRoomType: 'DOUBLE' as 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'QUADRUPLE' | 'QUINTUPLE',
        hasBreakfast: false
    });

    const [showEditModal, setShowEditModal] = useState(false);
    const [editForm, setEditForm] = useState({
        id: '',
        firstName: '',
        familyName: '',
        email: '',
        gender: 'M' as 'M' | 'F',
        groupId: '',
        flightId: '',
        requestedRoomType: 'DOUBLE' as 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'QUADRUPLE' | 'QUINTUPLE',
        hasBreakfast: false,
        phone: '',
        address: '',
        postalCode: '',
        city: '',
        invoiceNumber: ''
    });
    
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentForm, setPaymentForm] = useState({
        amount: '',
        method: 'TRANSFER' as 'CASH' | 'TRANSFER' | 'CARD' | 'CHECK',
        reference: ''
    });

    const [showEditPaymentModal, setShowEditPaymentModal] = useState(false);
    const [editingPayment, setEditingPayment] = useState<any>(null);
    const [editPaymentForm, setEditPaymentForm] = useState({
        amount: '',
        method: 'TRANSFER' as 'CASH' | 'TRANSFER' | 'CARD' | 'CHECK',
        reference: ''
    });

    const [showVisaModal, setShowVisaModal] = useState(false);
    const [visaForm, setVisaForm] = useState({
        status: 'APPROVED' as 'PENDING' | 'APPROVED' | 'REJECTED',
        visaUrl: 'https://supabase.co/storage/v1/object/public/visas/visa_approved_sample.pdf'
    });
    const [selectedVisaFile, setSelectedVisaFile] = useState<File | null>(null);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteConfirmText, setDeleteConfirmText] = useState('');

    const handleOpenVisaModal = () => {
        if (!selectedPilgrim) return;
        setVisaForm({
            status: (selectedPilgrim.visa_status || 'PENDING') as any,
            visaUrl: selectedPilgrim.visa_url || ''
        });
        setSelectedVisaFile(null);
        setShowVisaModal(true);
    };

    useEffect(() => {
        loadData();
    }, [groupFilter, visaFilter]);

    const loadData = async () => {
        setLoading(true);
        try {
            const list = await getPilgrimsList({
                groupId: groupFilter || undefined,
                visaStatus: visaFilter || undefined
            });
            setPilgrims(list);

            const fullList = await getPilgrimsList();
            setAllPilgrims(fullList);

            const grps = await getGroups();
            const sortedGrps = (grps || []).sort((a: any, b: any) => {
                const timeA = a.departure_date ? new Date(a.departure_date).getTime() : 0;
                const timeB = b.departure_date ? new Date(b.departure_date).getTime() : 0;
                if (timeA !== timeB) return timeA - timeB;
                return (a.name || '').localeCompare(b.name || '');
            });
            setGroups(sortedGrps);

            // Load registration requests
            const reqs = await getRegistrationRequests();
            setRequests(reqs);

            // Load emergency assistance requests
            const ast = await getAssistanceRequestsAction();
            if (ast.success && ast.requests) {
                setAssistanceRequests(ast.requests);
            }

            // Load pending payments for agency validation
            const pendingRes = await getPendingPaymentsAction();
            if (pendingRes.success && pendingRes.data) {
                setPendingPayments(pendingRes.data);
            }

            // Fetch hotels and flights
            const { hotels, flights: fls } = await getAvailableFlightsAndHotels();
            setDbHotels(hotels || []);
            setAvailableFlights(fls || []);

            // Load onboarding passcode
            const passcodeRes = await getAdminOnboardingPasscodeAction();
            if (passcodeRes.success && passcodeRes.passcode) {
                setOnboardingPasscode(passcodeRes.passcode);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleResolveAssistance = async (id: string) => {
        if (!confirm("Voulez-vous vraiment marquer cette alerte comme résolue ?")) return;
        setLoading(true);
        try {
            const res = await resolveAssistanceRequestAction(id);
            if (res.success) {
                await loadData();
            } else {
                alert(res.error || "Impossible de résoudre la demande.");
            }
        } catch (e) {
            console.error(e);
            alert("Une erreur inattendue est survenue.");
        } finally {
            setLoading(false);
        }
    };

    const handleSelectPilgrim = async (pilgrim: any) => {
        setSelectedPilgrim(pilgrim);
        const flightInfo = pilgrim.individual_flight_info || {};
        let flightsList = flightInfo.flights;
        if (!flightsList || !Array.isArray(flightsList) || flightsList.length === 0) {
            flightsList = [
                {
                    flight_number: flightInfo.flight_number || '',
                    airline: flightInfo.airline || '',
                    departure_airport: flightInfo.departure_airport || '',
                    arrival_airport: flightInfo.arrival_airport || '',
                    departure_time: flightInfo.departure_time || '',
                    arrival_time: flightInfo.arrival_time || ''
                }
            ];
        }
        setFlights(flightsList);
        setPnr(flightInfo.pnr || '');

        // Parse baggage policy
        const policy = flightInfo.baggage_policy || '';
        const souteMatch = policy.match(/Soute:\s*([^|]+)/i);
        const cabineMatch = policy.match(/Cabine:\s*([^|]+)/i);
        const mainMatch = policy.match(/Sac:\s*([^|]+)/i);
        setBaggageSoute(souteMatch ? souteMatch[1].trim() : '');
        setBaggageCabine(cabineMatch ? cabineMatch[1].trim() : '');
        setBaggageMain(mainMatch ? mainMatch[1].trim() : '');

        // Populate hotels
        const hotelInfo = pilgrim.individual_hotel_info || {};
        setMakkahHotelId(hotelInfo.makkah_hotel_id || '');
        setMadinahHotelId(hotelInfo.madinah_hotel_id || '');

        try {
            const payList = await getPilgrimPayments(pilgrim.id);
            setPayments(payList);
            
            const docsRes = await getPilgrimDocuments(pilgrim.id);
            if (docsRes.success && docsRes.documents) {
                setPilgrimDocs(docsRes.documents);
            } else {
                setPilgrimDocs([]);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleDeleteDocument = async (docId: string, type: string) => {
        const confirmMsg = type === 'INVOICE' 
            ? "Voulez-vous vraiment supprimer cette facture ?" 
            : "Voulez-vous vraiment supprimer ce document ?";
        if (!confirm(confirmMsg)) return;

        setLoading(true);
        try {
            const res = await deleteDocumentAction(docId);
            if (res.success) {
                alert("Document supprimé avec succès.");
                if (selectedPilgrim) {
                    await handleSelectPilgrim(selectedPilgrim);
                }
            } else {
                alert(res.error || "Erreur de suppression");
            }
        } catch (err: any) {
            console.error(err);
            alert("Erreur technique lors de la suppression");
        } finally {
            setLoading(false);
        }
    };

    const handleAddPilgrimSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await createPilgrim(addForm);
            if (res.success) {
                setShowAddModal(false);
                setAddForm({ firstName: '', familyName: '', email: '', gender: 'M', groupId: '', flightId: '', requestedRoomType: 'DOUBLE', hasBreakfast: false });
                await loadData();
            } else {
                alert(res.error || "Erreur lors de la création");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleEditPilgrimSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await updatePilgrimAction(editForm.id, {
                firstName: editForm.firstName,
                familyName: editForm.familyName,
                email: editForm.email,
                gender: editForm.gender,
                groupId: editForm.groupId || undefined,
                flightId: editForm.flightId,
                requestedRoomType: editForm.requestedRoomType,
                hasBreakfast: editForm.hasBreakfast,
                phone: editForm.phone,
                address: editForm.address,
                postalCode: editForm.postalCode,
                city: editForm.city,
                invoiceNumber: editForm.invoiceNumber
            });
            if (res.success) {
                setShowEditModal(false);
                const updatedList = await getPilgrimsList({
                    groupId: groupFilter || undefined,
                    visaStatus: visaFilter || undefined
                });
                setPilgrims(updatedList);
                const fullList = await getPilgrimsList();
                setAllPilgrims(fullList);
                const updatedPilgrim = updatedList.find((p: any) => p.id === editForm.id);
                if (updatedPilgrim) {
                    await handleSelectPilgrim(updatedPilgrim);
                }
            } else {
                alert(res.error || "Erreur lors de la modification");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleSavePasscode = async () => {
        if (!onboardingPasscode.trim()) {
            alert("Le mot de passe ne peut pas être vide.");
            return;
        }
        setIsSavingPasscode(true);
        try {
            const res = await updateAgencyOnboardingPasscode(onboardingPasscode);
            if (res.success) {
                alert("Mot de passe d'enrôlement pèlerins mis à jour avec succès !");
            } else {
                alert(res.error || "Erreur de mise à jour du mot de passe.");
            }
        } catch {
            alert("Erreur technique lors de la mise à jour.");
        } finally {
            setIsSavingPasscode(false);
        }
    };

    const handleCopyOnboardingLink = () => {
        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const fullUrl = `${origin}/inscription`;
        navigator.clipboard.writeText(fullUrl);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
    };

    const handleExportJson = async () => {
        try {
            setExportingType('json');
            const res = await exportAllPilgrimsDataAction();
            if (!res.success || !res.pilgrims) {
                alert(res.error || "Erreur lors de l'exportation des données au format JSON.");
                return;
            }

            const jsonString = JSON.stringify(res, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const downloadAnchor = document.createElement('a');
            const today = new Date().toISOString().split('T')[0];
            downloadAnchor.setAttribute("href", url);
            downloadAnchor.setAttribute("download", `nusuk-alsalam-pelerins-${today}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
            URL.revokeObjectURL(url);
        } catch (err: any) {
            console.error("Erreur lors du téléchargement JSON:", err);
            alert("Erreur lors de la génération du fichier JSON pour IA.");
        } finally {
            setExportingType(null);
        }
    };

    const handleExportCsv = async () => {
        try {
            setExportingType('csv');
            const res = await exportAllPilgrimsDataAction();
            if (!res.success || !res.pilgrims) {
                alert(res.error || "Erreur lors de l'exportation des données au format CSV/Excel.");
                return;
            }

            const headers = [
                "ID Pèlerin",
                "Nom Complet",
                "Prénom",
                "Nom de Famille",
                "Genre",
                "Téléphone",
                "Email",
                "Adresse",
                "Code Postal",
                "Ville",
                "Groupe",
                "Date Départ",
                "Date Retour",
                "Aéroport Départ",
                "Statut Groupe",
                "Rôle Familial",
                "Chef de Famille",
                "Taille Famille",
                "Membres de la Famille",
                "Type Chambre",
                "Petit-Déjeuner",
                "Prix Forfait",
                "N° Facture",
                "Statut Visa",
                "Enregistrement Fait",
                "Date Inscription"
            ];

            const escapeCsv = (val: any) => {
                if (val === null || val === undefined) return '""';
                const str = String(val).replace(/"/g, '""');
                return `"${str}"`;
            };

            const rows = res.pilgrims.map(p => [
                escapeCsv(p.id),
                escapeCsv(p.full_name),
                escapeCsv(p.first_name),
                escapeCsv(p.family_name),
                escapeCsv(p.gender),
                escapeCsv(p.phone),
                escapeCsv(p.email),
                escapeCsv(p.address),
                escapeCsv(p.postal_code),
                escapeCsv(p.city),
                escapeCsv(p.group_name),
                escapeCsv(p.departure_date),
                escapeCsv(p.return_date),
                escapeCsv(p.departure_airport),
                escapeCsv(p.group_status),
                escapeCsv(p.family_role),
                escapeCsv(p.family_head_name),
                escapeCsv(p.family_size),
                escapeCsv(p.family_members.join(', ')),
                escapeCsv(p.requested_room_type),
                escapeCsv(p.has_breakfast ? "Oui" : "Non"),
                escapeCsv(p.package_price),
                escapeCsv(p.invoice_number),
                escapeCsv(p.visa_status),
                escapeCsv(p.checkin_done ? "Oui" : "Non"),
                escapeCsv(p.created_at)
            ].join(';'));

            // BOM UTF-8 (\uFEFF) pour compatibilité totale Microsoft Excel avec accents
            const csvContent = "\uFEFF" + [headers.join(';'), ...rows].join('\r\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const downloadAnchor = document.createElement('a');
            const today = new Date().toISOString().split('T')[0];
            downloadAnchor.setAttribute("href", url);
            downloadAnchor.setAttribute("download", `mon-omra-pelerins-excel-${today}.csv`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
            URL.revokeObjectURL(url);
        } catch (err: any) {
            console.error("Erreur lors du téléchargement CSV/Excel:", err);
            alert("Erreur lors de la génération du fichier CSV/Excel.");
        } finally {
            setExportingType(null);
        }
    };

    const handleQuickAssignGroup = async () => {
        if (!selectedPilgrim || !quickAssignGroupId) return;
        setLoading(true);
        try {
            const res = await updatePilgrimAction(selectedPilgrim.id, {
                firstName: selectedPilgrim.first_name,
                familyName: selectedPilgrim.family_name,
                gender: selectedPilgrim.gender as 'M' | 'F',
                email: selectedPilgrim.email || '',
                groupId: quickAssignGroupId
            });
            if (res.success) {
                setQuickAssignGroupId('');
                await loadData();
                alert("Pèlerin affecté au groupe avec succès !");
            } else {
                alert(res.error || "Erreur lors de l'affectation.");
            }
        } catch {
            alert("Erreur lors de l'affectation.");
        } finally {
            setLoading(false);
        }
    };

    const handlePaymentSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedPilgrim) return;
        setLoading(true);
        try {
            const res = await addPayment(
                selectedPilgrim.id, 
                parseFloat(paymentForm.amount), 
                paymentForm.method, 
                paymentForm.reference
            );
            if (res.success) {
                setShowPaymentModal(false);
                setPaymentForm({ amount: '', method: 'TRANSFER', reference: '' });
                await handleSelectPilgrim(selectedPilgrim);
            } else {
                alert(res.error || "Erreur de règlement");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleEditPayment = (payment: any) => {
        setEditingPayment(payment);
        setEditPaymentForm({
            amount: payment.amount.toString(),
            method: payment.method,
            reference: payment.reference || ''
        });
        setShowEditPaymentModal(true);
    };

    const handleEditPaymentSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingPayment || !selectedPilgrim) return;
        setLoading(true);
        try {
            const res = await updatePayment(
                editingPayment.id,
                parseFloat(editPaymentForm.amount),
                editPaymentForm.method,
                editPaymentForm.reference
            );
            if (res.success) {
                setShowEditPaymentModal(false);
                setEditingPayment(null);
                await handleSelectPilgrim(selectedPilgrim);
                alert("Règlement modifié avec succès !");
            } else {
                alert(res.error || "Erreur de modification");
            }
        } catch (err: any) {
            console.error(err);
            alert("Erreur lors de la modification");
        } finally {
            setLoading(false);
        }
    };

    const handleDeletePayment = async (paymentId: string) => {
        if (!window.confirm("Êtes-vous sûr de vouloir supprimer définitivement ce règlement ?")) {
            return;
        }
        if (!selectedPilgrim) return;
        setLoading(true);
        try {
            const res = await deletePayment(paymentId);
            if (res.success) {
                await handleSelectPilgrim(selectedPilgrim);
                alert("Règlement supprimé avec succès !");
            } else {
                alert(res.error || "Erreur de suppression");
            }
        } catch (err: any) {
            console.error(err);
            alert("Erreur lors de la suppression");
        } finally {
            setLoading(false);
        }
    };

    const handleApprovePayment = async (paymentId: string) => {
        setPaymentActionLoading(paymentId);
        try {
            const res = await approvePaymentAction(paymentId);
            if (res.success) {
                const pendingRes = await getPendingPaymentsAction();
                if (pendingRes.success && pendingRes.data) {
                    setPendingPayments(pendingRes.data);
                }
                if (selectedPilgrim) {
                    await handleSelectPilgrim(selectedPilgrim);
                }
                alert("Paiement validé avec succès ! L'encaissement a été confirmé.");
            } else {
                alert(res.error || "Erreur lors de la validation du paiement");
            }
        } catch (err: any) {
            console.error(err);
            alert("Erreur lors de la validation du paiement");
        } finally {
            setPaymentActionLoading(null);
        }
    };

    const handleOpenRejectModal = (payment: any) => {
        setRejectingPayment(payment);
        setRejectionReason('');
        setShowRejectPaymentModal(true);
    };

    const handleConfirmRejectPayment = async () => {
        if (!rejectingPayment) return;
        if (!rejectionReason.trim()) {
            alert("Veuillez renseigner un motif de refus.");
            return;
        }

        setPaymentActionLoading(rejectingPayment.id);
        try {
            const res = await rejectPaymentAction(rejectingPayment.id, rejectionReason.trim());
            if (res.success) {
                setShowRejectPaymentModal(false);
                setRejectingPayment(null);
                setRejectionReason('');
                const pendingRes = await getPendingPaymentsAction();
                if (pendingRes.success && pendingRes.data) {
                    setPendingPayments(pendingRes.data);
                }
                if (selectedPilgrim) {
                    await handleSelectPilgrim(selectedPilgrim);
                }
                alert("Paiement refusé. Le pèlerin a été notifié du motif.");
            } else {
                alert(res.error || "Erreur lors du refus");
            }
        } catch (err: any) {
            console.error(err);
            alert("Erreur lors du refus du paiement");
        } finally {
            setPaymentActionLoading(null);
        }
    };

    const handleViewPaymentProof = async (proofPath: string, paymentId: string) => {
        setViewingProofId(paymentId);
        try {
            const res = await getPaymentProofSignedUrlAction(proofPath);
            if (res.success && res.signedUrl) {
                window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
            } else {
                alert(res.error || "Impossible d'accéder au justificatif");
            }
        } catch (err: any) {
            console.error(err);
            alert("Erreur lors de la consultation du justificatif");
        } finally {
            setViewingProofId(null);
        }
    };

    const handleVisaSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedPilgrim) return;
        setLoading(true);
        try {
            let currentVisaUrl = visaForm.status === 'APPROVED' ? visaForm.visaUrl : undefined;

            if (visaForm.status === 'APPROVED' && selectedVisaFile) {
                const formData = new FormData();
                formData.append('file', selectedVisaFile);
                const uploadRes = await uploadVisaDocument(selectedPilgrim.id, formData);
                if (uploadRes.error) {
                    alert(uploadRes.error);
                    return;
                }
                currentVisaUrl = uploadRes.path;
            }

            const res = await updateVisaStatus(
                selectedPilgrim.id, 
                visaForm.status, 
                currentVisaUrl
            );
            if (res.success) {
                setShowVisaModal(false);
                const list = await getPilgrimsList({
                    groupId: groupFilter || undefined,
                    visaStatus: visaFilter || undefined
                });
                setPilgrims(list);
                const updatedSelected = list.find((p: any) => p.id === selectedPilgrim.id);
                if (updatedSelected) {
                    setSelectedPilgrim(updatedSelected);
                }
            } else {
                alert(res.error || "Erreur de visa");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleDeletePilgrim = async () => {
        if (!selectedPilgrim || deleteConfirmText !== 'SUPPRIMER') return;
        setLoading(true);
        try {
            const res = await deletePilgrimAction(selectedPilgrim.id);
            if (res.success) {
                setShowDeleteModal(false);
                setSelectedPilgrim(null);
                setDeleteConfirmText('');
                await loadData();
                alert("Pèlerin supprimé avec succès.");
            } else {
                alert(res.error || "Erreur de suppression");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleApproveSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRequest) return;
        setLoading(true);
        try {
            const res = await approveRegistrationRequest(selectedRequest.id, approveForm.groupId || undefined);
            if (res.success) {
                setShowApproveModal(false);
                setSelectedRequest(null);
                await loadData();
            } else {
                alert(res.error || "Erreur lors de l'approbation");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleRejectRequest = async (requestId: string) => {
        setLoading(true);
        try {
            const res = await rejectRegistrationRequest(requestId);
            if (res.success) {
                await loadData();
            } else {
                alert(res.error || "Erreur lors du traitement");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleAddFlightSegment = () => {
        setFlights((prev) => [
            ...prev,
            { flight_number: '', airline: '', departure_airport: '', arrival_airport: '', departure_time: '', arrival_time: '' }
        ]);
    };

    const handleRemoveFlightSegment = (index: number) => {
        if (flights.length <= 1) {
            alert("Vous devez avoir au moins un segment de vol.");
            return;
        }
        setFlights((prev) => prev.filter((_, i) => i !== index));
    };

    const handleFlightSegmentChange = (index: number, key: string, value: string) => {
        setFlights((prev) => prev.map((f, i) => i === index ? { ...f, [key]: value } : f));
    };

    const handleOcrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        
        try {
            setOcrLoading(true);
            const formData = new FormData();
            formData.append('ticket', file);
            
            const res = await extractFlightTicketOCR(formData);
            if (res.success && res.data) {
                const parsed = res.data;
                
                // Set flights
                if (parsed.segments && Array.isArray(parsed.segments) && parsed.segments.length > 0) {
                    setFlights(parsed.segments.map((s: any) => ({
                        flight_number: s.flight_number || '',
                        airline: s.airline || '',
                        departure_airport: s.departure_airport || '',
                        arrival_airport: s.arrival_airport || '',
                        departure_time: s.departure_time ? s.departure_time.substring(0, 16) : '',
                        arrival_time: s.arrival_time ? s.arrival_time.substring(0, 16) : ''
                    })));
                } else {
                    setFlights([
                        {
                            flight_number: parsed.flight_number || '',
                            airline: parsed.airline || '',
                            departure_airport: parsed.departure_airport || '',
                            arrival_airport: parsed.arrival_airport || '',
                            departure_time: parsed.departure_time ? parsed.departure_time.substring(0, 16) : '',
                            arrival_time: parsed.arrival_time ? parsed.arrival_time.substring(0, 16) : ''
                        }
                    ]);
                }

                setPnr(parsed.pnr || '');

                // Try to parse baggage_policy
                const policy = parsed.baggage_policy || '';
                const souteMatch = policy.match(/Soute:\s*([^|]+)/i);
                const cabineMatch = policy.match(/Cabine:\s*([^|]+)/i);
                const mainMatch = policy.match(/Sac:\s*([^|]+)/i);
                
                setBaggageSoute(souteMatch ? souteMatch[1].trim() : (policy.toLowerCase().includes('23kg') ? '23kg' : ''));
                setBaggageCabine(cabineMatch ? cabineMatch[1].trim() : (policy.toLowerCase().includes('8kg') ? '8kg' : ''));
                setBaggageMain(mainMatch ? mainMatch[1].trim() : '');

                alert("Billet d'avion analysé et importé avec succès !");
            } else {
                alert(res.error || "Impossible d'analyser le billet.");
            }
        } catch (err) {
            console.error(err);
            alert("Erreur lors de l'analyse du document.");
        } finally {
            setOcrLoading(false);
        }
    };

    const handleTextAiParse = async () => {
        if (!textToParse || textToParse.trim().length === 0) {
            alert("Veuillez coller un texte à analyser.");
            return;
        }

        try {
            setTextLoading(true);
            const res = await extractFlightTicketFromText(textToParse);
            if (res.success && res.data) {
                const parsed = res.data;

                // Set flights
                if (parsed.segments && Array.isArray(parsed.segments) && parsed.segments.length > 0) {
                    setFlights(parsed.segments.map((s: any) => ({
                        flight_number: s.flight_number || '',
                        airline: s.airline || '',
                        departure_airport: s.departure_airport || '',
                        arrival_airport: s.arrival_airport || '',
                        departure_time: s.departure_time ? s.departure_time.substring(0, 16) : '',
                        arrival_time: s.arrival_time ? s.arrival_time.substring(0, 16) : ''
                    })));
                } else {
                    setFlights([
                        {
                            flight_number: parsed.flight_number || '',
                            airline: parsed.airline || '',
                            departure_airport: parsed.departure_airport || '',
                            arrival_airport: parsed.arrival_airport || '',
                            departure_time: parsed.departure_time ? parsed.departure_time.substring(0, 16) : '',
                            arrival_time: parsed.arrival_time ? parsed.arrival_time.substring(0, 16) : ''
                        }
                    ]);
                }

                setPnr(parsed.pnr || '');

                // Try to parse baggage_policy
                const policy = parsed.baggage_policy || '';
                const souteMatch = policy.match(/Soute:\s*([^|]+)/i);
                const cabineMatch = policy.match(/Cabine:\s*([^|]+)/i);
                const mainMatch = policy.match(/Sac:\s*([^|]+)/i);
                
                setBaggageSoute(souteMatch ? souteMatch[1].trim() : (policy.toLowerCase().includes('23kg') ? '23kg' : ''));
                setBaggageCabine(cabineMatch ? cabineMatch[1].trim() : (policy.toLowerCase().includes('8kg') ? '8kg' : ''));
                setBaggageMain(mainMatch ? mainMatch[1].trim() : '');

                alert("Plan de vol analysé et pré-rempli avec succès !");
                setShowTextAiArea(false);
                setTextToParse('');
            } else {
                alert(res.error || "Impossible d'analyser le plan de vol.");
            }
        } catch (err) {
            console.error(err);
            alert("Erreur lors de l'analyse du plan de vol.");
        } finally {
            setTextLoading(false);
        }
    };

    const handleSaveFlightInfo = async () => {
        if (!selectedPilgrim) return;
        setLoading(true);

        const finalBaggagePolicy = [
            baggageSoute ? `Soute: ${baggageSoute}` : '',
            baggageCabine ? `Cabine: ${baggageCabine}` : '',
            baggageMain ? `Sac: ${baggageMain}` : ''
        ].filter(Boolean).join(' | ');

        const flightInfoToSave = {
            flights,
            pnr,
            baggage_policy: finalBaggagePolicy || 'Aucun bagage'
        };

        try {
            const res = await saveIndividualFlightInfo(selectedPilgrim.id, flightInfoToSave);
            if (res.success) {
                alert("Informations de vol enregistrées avec succès !");
                setSelectedPilgrim((prev: any) => ({
                    ...prev,
                    individual_flight_info: flightInfoToSave
                }));
                // Reload list to update local database states
                const list = await getPilgrimsList({
                    groupId: groupFilter || undefined,
                    visaStatus: visaFilter || undefined
                });
                setPilgrims(list);
            } else {
                alert(res.error || "Erreur lors de la sauvegarde.");
            }
        } catch (e) {
            console.error(e);
            alert("Erreur lors de la sauvegarde.");
        } finally {
            setLoading(false);
        }
    };

    const handleSaveHotelInfo = async () => {
        if (!selectedPilgrim) return;
        setLoading(true);

        const hotelInfoToSave = {
            makkah_hotel_id: makkahHotelId || null,
            madinah_hotel_id: madinahHotelId || null
        };

        try {
            const res = await saveIndividualHotelInfo(selectedPilgrim.id, hotelInfoToSave);
            if (res.success) {
                alert("Informations d'hôtels enregistrées avec succès !");
                setSelectedPilgrim((prev: any) => ({
                    ...prev,
                    individual_hotel_info: hotelInfoToSave
                }));
                // Reload list to update local database states
                const list = await getPilgrimsList({
                    groupId: groupFilter || undefined,
                    visaStatus: visaFilter || undefined
                });
                setPilgrims(list);
            } else {
                alert(res.error || "Erreur lors de la sauvegarde.");
            }
        } catch (e) {
            console.error(e);
            alert("Erreur lors de la sauvegarde.");
        } finally {
            setLoading(false);
        }
    };

    const handleLinkFamilyMember = async () => {
        if (!selectedPilgrim || !selectedFamilyMemberId) return;
        setLoading(true);
        try {
            const res = await linkFamilyMember(selectedPilgrim.id, selectedFamilyMemberId);
            if (res.success) {
                alert("Membre de la famille lié avec succès !");
                setSelectedFamilyMemberId('');
                setFamilySearchText('');
                // Reload list to update local state
                const list = await getPilgrimsList({
                    groupId: groupFilter || undefined,
                    visaStatus: visaFilter || undefined
                });
                setPilgrims(list);
                const fullList = await getPilgrimsList();
                setAllPilgrims(fullList);
                // Refresh selected pilgrim reference in UI
                const updatedSelected = list.find((p: any) => p.id === selectedPilgrim.id);
                if (updatedSelected) setSelectedPilgrim(updatedSelected);
            } else {
                alert(res.error || "Erreur lors de la liaison.");
            }
        } catch (e) {
            console.error(e);
            alert("Erreur lors de la liaison.");
        } finally {
            setLoading(false);
        }
    };

    const handleUnlinkFamilyMember = async (memberId: string) => {
        if (!confirm("Voulez-vous vraiment retirer ce membre de la famille ?")) return;
        setLoading(true);
        try {
            const res = await unlinkFamilyMember(memberId);
            if (res.success) {
                alert("Membre de la famille détaché !");
                // Reload list
                const list = await getPilgrimsList({
                    groupId: groupFilter || undefined,
                    visaStatus: visaFilter || undefined
                });
                setPilgrims(list);
                const fullList = await getPilgrimsList();
                setAllPilgrims(fullList);
                // Refresh selected pilgrim reference in UI
                const updatedSelected = list.find((p: any) => p.id === selectedPilgrim.id);
                if (updatedSelected) setSelectedPilgrim(updatedSelected);
            } else {
                alert(res.error || "Erreur lors de la suppression du lien.");
            }
        } catch (e) {
            console.error(e);
            alert("Erreur lors de la suppression.");
        } finally {
            setLoading(false);
        }
    };

    const totalPaid = payments.reduce((acc, p) => p.status === 'COMPLETED' ? acc + parseFloat(p.amount) : acc, 0);
    const tripPrice = selectedPilgrim?.package_price !== undefined && selectedPilgrim?.package_price !== null ? Number(selectedPilgrim.package_price) : 2500;
    const remainingBalance = tripPrice - totalPaid;

    const viewPilgrims = pilgrims.filter(p => {
        if (activeView === 'pilgrims') {
            return p.group_status !== 'Terminé';
        } else if (activeView === 'archived') {
            return p.group_status === 'Terminé';
        }
        return true;
    });

    const filteredPilgrims = viewPilgrims.filter(p => 
        `${p.first_name} ${p.family_name}`.toLowerCase().includes(search.toLowerCase())
    );

    const pilgrimPool = allPilgrims.length > 0 ? allPilgrims : pilgrims;
    const unassignedPilgrimsCount = pilgrimPool.filter(p => !p.group_id && p.group_status !== 'Terminé').length;
    const linkedFamilyMembers = pilgrimPool.filter(p => p.family_head_id === selectedPilgrim?.id);
    const eligiblePilgrimsToLink = pilgrimPool.filter(p => 
        p.id !== selectedPilgrim?.id &&
        p.family_head_id !== selectedPilgrim?.id
    );

    return (
        <div className="space-y-8 font-inter pb-12">
            {/* Header */}
            <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                <div>
                    <h1 className="text-4xl font-black uppercase tracking-tighter text-main">Espace <span className="text-emerald-500">Conciergerie</span></h1>
                    <p className="text-dim text-sm mt-1 italic">Administration, validation des visas et encaissements pèlerins.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                    {/* Raccourci Import CSV / JSON */}
                    <Link
                        href="/backoffice/import"
                        title="Importer une base CSV ou JSON (Pèlerins, Groupes, Hôtels, Vols, Hajj)"
                        className="flex items-center gap-2 px-4 py-3 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-400 rounded-2xl font-black uppercase tracking-wider text-[10px] transition-all shadow-md active:scale-95"
                    >
                        <Upload className="w-4 h-4 text-amber-400" />
                        <span>Importer CSV / JSON</span>
                    </Link>

                    {/* Bouton Export JSON IA */}
                    <button 
                        type="button"
                        onClick={handleExportJson}
                        disabled={exportingType !== null}
                        title="Télécharger l'ensemble des données au format JSON structuré pour traitement IA / LLM"
                        className="flex items-center gap-2 px-4 py-3 bg-slate-900/80 hover:bg-slate-800 border border-emerald-500/30 hover:border-emerald-500/60 text-emerald-400 rounded-2xl font-black uppercase tracking-wider text-[10px] transition-all shadow-md active:scale-95 disabled:opacity-50"
                    >
                        {exportingType === 'json' ? (
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                        ) : (
                            <FileCode className="w-4 h-4 text-emerald-400" />
                        )}
                        <span>Exporter JSON (IA)</span>
                    </button>

                    {/* Bouton Export Excel / CSV */}
                    <button 
                        type="button"
                        onClick={handleExportCsv}
                        disabled={exportingType !== null}
                        title="Télécharger l'ensemble des données au format CSV / Excel avec colonnes et accents préservés"
                        className="flex items-center gap-2 px-4 py-3 bg-slate-900/80 hover:bg-slate-800 border border-emerald-500/30 hover:border-emerald-500/60 text-emerald-400 rounded-2xl font-black uppercase tracking-wider text-[10px] transition-all shadow-md active:scale-95 disabled:opacity-50"
                    >
                        {exportingType === 'csv' ? (
                            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                        ) : (
                            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                        )}
                        <span>Exporter Excel / CSV</span>
                    </button>

                    {/* Bouton Ajouter un Pèlerin */}
                    <button 
                        onClick={() => setShowAddModal(true)}
                        className="flex items-center gap-2 px-6 py-3 bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-500 text-white dark:text-[#050605] rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all shadow-lg hover:shadow-emerald-500/20 active:scale-95"
                    >
                        <Plus className="w-4 h-4" /> Ajouter un Pèlerin
                    </button>
                </div>
            </header>

            {/* Portail d'Auto-Enrôlement Pèlerins */}
            <div className="bg-gradient-to-r from-slate-900/90 via-emerald-950/30 to-slate-900/90 border border-emerald-500/20 rounded-3xl p-5 sm:p-6 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="space-y-1.5 max-w-xl">
                    <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> Auto-Enrôlement Pèlerins
                        </span>
                        <h3 className="text-sm font-black uppercase tracking-wider text-main m-0">
                            Portail d&apos;inscription autonome
                        </h3>
                    </div>
                    <p className="text-xs text-dim">
                        Transmettez ce lien et votre mot de passe à vos clients après encaissement. Ils saisissent leurs coordonnées, adresse, dates et numéro de facture directement à votre place.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                        <span className="text-dim text-[11px]">Lien à communiquer :</span>
                        <code className="bg-[#050605] px-2.5 py-1 rounded-lg text-emerald-400 font-mono text-[11px] border border-emerald-500/20 select-all">
                            /inscription
                        </code>
                        <button
                            type="button"
                            onClick={handleCopyOnboardingLink}
                            className="px-3 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-lg text-[10px] font-bold text-emerald-400 transition-colors flex items-center gap-1"
                        >
                            <Copy className="w-3 h-3" />
                            <span>{copiedLink ? "Copié !" : "Copier le lien"}</span>
                        </button>
                    </div>
                </div>

                {/* Configuration Mot de Passe Agence */}
                <div className="bg-[#050605]/80 border border-emerald-500/20 rounded-2xl p-4 w-full md:w-auto min-w-[290px] space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-dim">
                        <span className="flex items-center gap-1">
                            <Key className="w-3 h-3 text-amber-400" />
                            <span>Mot de passe d&apos;accès :</span>
                        </span>
                        <span className="text-emerald-400 font-bold">Actif</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={onboardingPasscode}
                            onChange={(e) => setOnboardingPasscode(e.target.value)}
                            placeholder="Ex: OMRA2026"
                            className="bg-[#0b0e0c] border border-white/10 rounded-xl px-3 py-2 text-main font-mono font-bold text-xs uppercase focus:outline-none focus:border-emerald-500 w-full"
                        />
                        <button
                            type="button"
                            onClick={handleSavePasscode}
                            disabled={isSavingPasscode}
                            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-[#050605] font-black rounded-xl text-xs transition-colors shrink-0 disabled:opacity-50"
                        >
                            {isSavingPasscode ? "..." : "Enregistrer"}
                        </button>
                    </div>
                    <span className="text-[10px] text-dim/75 block">
                        Modifiable à volonté. À donner aux clients après paiement.
                    </span>
                </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-6 border-b border-emerald-500/10 pb-1">
                <button
                    onClick={() => setActiveView('pilgrims')}
                    className={`pb-3 text-xs font-black uppercase tracking-widest transition-all border-b-2 ${activeView === 'pilgrims' ? 'border-emerald-500 text-main' : 'border-transparent text-dim hover:text-main'}`}
                >
                    Pèlerins Actifs ({pilgrims.filter(p => p.group_status !== 'Terminé').length})
                </button>
                <button
                    onClick={() => setActiveView('archived')}
                    className={`pb-3 text-xs font-black uppercase tracking-widest transition-all border-b-2 ${activeView === 'archived' ? 'border-emerald-500 text-main' : 'border-transparent text-dim hover:text-main'}`}
                >
                    Pèlerins Archivés ({pilgrims.filter(p => p.group_status === 'Terminé').length})
                </button>
                <button
                    onClick={() => setActiveView('requests')}
                    className={`pb-3 text-xs font-black uppercase tracking-widest transition-all border-b-2 relative ${activeView === 'requests' ? 'border-emerald-500 text-main' : 'border-transparent text-dim hover:text-main'}`}
                >
                    Demandes ({requests.length})
                    {requests.length > 0 && (
                        <span className="absolute -top-1 -right-4 bg-red-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full animate-pulse">
                            {requests.length}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => setActiveView('payments')}
                    className={`pb-3 text-xs font-black uppercase tracking-widest transition-all border-b-2 relative ${activeView === 'payments' ? 'border-emerald-500 text-main' : 'border-transparent text-dim hover:text-main'}`}
                >
                    Paiements à valider ({pendingPayments.length})
                    {pendingPayments.length > 0 && (
                        <span className="absolute -top-1 -right-4 bg-amber-500 text-black text-[8px] font-black px-1.5 py-0.5 rounded-full animate-pulse shadow-sm">
                            {pendingPayments.length}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => setActiveView('urgences')}
                    className={`pb-3 text-xs font-black uppercase tracking-widest transition-all border-b-2 relative ${activeView === 'urgences' ? 'border-red-500 text-main' : 'border-transparent text-dim hover:text-main'}`}
                >
                    Urgences & SOS ({assistanceRequests.length})
                    {assistanceRequests.length > 0 && (
                        <span className="absolute -top-1 -right-4 bg-red-500 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full animate-pulse shadow-sm">
                            {assistanceRequests.length}
                        </span>
                    )}
                </button>
            </div>

            {activeView === 'pilgrims' || activeView === 'archived' ? (
                <>
                    {/* Filters Row */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="glass flex items-center px-4 rounded-2xl border-emerald-500/5">
                            <Search className="w-5 h-5 text-dim mr-2" />
                            <input 
                                type="text" 
                                placeholder="Rechercher un pèlerin..." 
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="bg-transparent border-0 outline-none w-full py-3 text-sm text-main"
                            />
                        </div>
                        <select 
                            value={groupFilter}
                            onChange={(e) => setGroupFilter(e.target.value)}
                            className="glass px-4 py-3 rounded-2xl border border-emerald-500/5 text-sm text-main outline-none"
                        >
                            <option value="" className="bg-[#0b0e0c] text-main">Tous les groupes</option>
                            <option value="UNASSIGNED" className="bg-[#0b0e0c] text-amber-400 font-medium">
                                Sans groupe / Non affecté ({unassignedPilgrimsCount})
                            </option>
                            {groups.map(g => (
                                <option key={g.id} value={g.id} className="bg-[#0b0e0c] text-main">{g.name}</option>
                            ))}
                        </select>
                        <select 
                            value={visaFilter}
                            onChange={(e) => setVisaFilter(e.target.value)}
                            className="glass px-4 py-3 rounded-2xl border border-emerald-500/5 text-sm text-main outline-none"
                        >
                            <option value="" className="bg-[#0b0e0c] text-main">Tous les statuts de Visa</option>
                            <option value="PENDING" className="bg-[#0b0e0c] text-main">En attente / En cours</option>
                            <option value="APPROVED" className="bg-[#0b0e0c] text-main">Approuvé</option>
                            <option value="REJECTED" className="bg-[#0b0e0c] text-main">Rejeté</option>
                        </select>
                    </div>

                    {/* Split Screen Layout */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                        {/* Left Side: Pilgrims List */}
                        <div className="lg:col-span-5 glass p-6 rounded-[2.5rem] border-emerald-500/5 flex flex-col">
                            <h3 className="text-sm font-black uppercase tracking-wider text-main mb-4 flex items-center gap-2">
                                <Users className="w-4 h-4 text-emerald-500" /> Pèlerins enregistrés ({filteredPilgrims.length})
                            </h3>
                            
                            {loading ? (
                                <div className="flex justify-center items-center py-12">
                                    <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                                </div>
                            ) : filteredPilgrims.length === 0 ? (
                                <p className="text-center text-dim text-sm italic py-12">Aucun pèlerin trouvé.</p>
                            ) : (
                                <div className="space-y-3 overflow-y-auto max-h-[60vh] pr-2">
                                    {filteredPilgrims.map((p) => (
                                        <div 
                                            key={p.id}
                                            onClick={() => handleSelectPilgrim(p)}
                                            className={`p-4 rounded-2xl cursor-pointer border transition-all ${
                                                selectedPilgrim?.id === p.id 
                                                    ? 'bg-emerald-500/10 border-emerald-500/30 shadow-inner' 
                                                    : 'glass border-emerald-500/5 hover:bg-emerald-500/5'
                                            }`}
                                        >
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <h4 className="font-bold text-sm text-main uppercase flex items-center gap-2">
                                                        {p.gender === 'F' && (
                                                            <span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block shrink-0 shadow-[0_0_8px_rgba(236,72,153,0.4)]" title="Féminin"></span>
                                                        )}
                                                        {p.gender === 'M' && (
                                                            <span className="w-2.5 h-2.5 rounded-full bg-blue-400 inline-block shrink-0 shadow-[0_0_8px_rgba(96,165,250,0.4)]" title="Masculin"></span>
                                                        )}
                                                        <span>{p.first_name} {p.family_name}</span>
                                                    </h4>
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                        <p className="text-[10px] text-dim font-bold uppercase tracking-widest">{p.group_name}</p>
                                                        {p.invoice_number && (
                                                            <span className="text-[9px] font-mono font-bold text-amber-400 bg-amber-400/10 px-1.5 py-0.5 rounded border border-amber-400/20">
                                                                Fac: {p.invoice_number}
                                                            </span>
                                                        )}
                                                        {!p.group_id && (
                                                            <span className="text-[8px] font-black text-rose-400 bg-rose-500/10 border border-rose-500/20 px-1.5 py-0.5 rounded">
                                                                À affecter
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex gap-2">
                                                    {p.visa_status === 'APPROVED' ? (
                                                        <span className="bg-emerald-500/10 text-emerald-500 text-[8px] font-black uppercase px-2 py-0.5 rounded border border-emerald-500/20">Visa OK</span>
                                                    ) : p.visa_status === 'REJECTED' ? (
                                                        <span className="bg-red-500/10 text-red-500 text-[8px] font-black uppercase px-2 py-0.5 rounded border border-red-500/20">Visa Rejeté</span>
                                                    ) : (
                                                        <span className="bg-amber-500/10 text-amber-500 text-[8px] font-black uppercase px-2 py-0.5 rounded border border-amber-500/20">Visa En Cours</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Right Side: Detail Panel */}
                        <div className="lg:col-span-7 space-y-6">
                            {selectedPilgrim ? (
                                <div className="glass p-8 rounded-[2.5rem] border-emerald-500/5 space-y-8">
                                    {/* Summary Card */}
                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-emerald-500/10">
                                        <div>
                                            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-500">FICHE DÉTAILLÉE</span>
                                            <h2 className="text-3xl font-black uppercase tracking-tighter text-main mt-1 flex items-center gap-3">
                                                {selectedPilgrim.gender === 'F' && (
                                                    <span className="w-4 h-4 rounded-full bg-pink-500 inline-block shrink-0 shadow-[0_0_12px_rgba(236,72,153,0.5)]" title="Féminin"></span>
                                                )}
                                                {selectedPilgrim.gender === 'M' && (
                                                    <span className="w-4 h-4 rounded-full bg-blue-400 inline-block shrink-0 shadow-[0_0_12px_rgba(96,165,250,0.5)]" title="Masculin"></span>
                                                )}
                                                <span>{selectedPilgrim.first_name} {selectedPilgrim.family_name}</span>
                                            </h2>
                                            <p className="text-xs text-dim italic mt-0.5">Groupe : {selectedPilgrim.group_name}</p>
                                        </div>
                                        <div className="flex gap-2">
                                            <button 
                                                onClick={() => {
                                                    setEditForm({
                                                        id: selectedPilgrim.id,
                                                        firstName: selectedPilgrim.first_name,
                                                        familyName: selectedPilgrim.family_name,
                                                        email: selectedPilgrim.email || '',
                                                        gender: selectedPilgrim.gender as 'M' | 'F',
                                                        groupId: selectedPilgrim.group_id || '',
                                                        flightId: selectedPilgrim.individual_flight_info?.selected_flight_id || '',
                                                        requestedRoomType: selectedPilgrim.requested_room_type || 'DOUBLE',
                                                        hasBreakfast: !!selectedPilgrim.has_breakfast,
                                                        phone: selectedPilgrim.phone || '',
                                                        address: selectedPilgrim.address || '',
                                                        postalCode: selectedPilgrim.postal_code || '',
                                                        city: selectedPilgrim.city || '',
                                                        invoiceNumber: selectedPilgrim.invoice_number || ''
                                                    });
                                                    setShowEditModal(true);
                                                }}
                                                className="btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 border border-emerald-500/10 hover:bg-emerald-500/5 transition-all text-main"
                                            >
                                                <Edit className="w-3.5 h-3.5 text-emerald-500" /> Modifier Profil
                                            </button>
                                            <button 
                                                onClick={() => handleOpenVisaModal()}
                                                className="btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 border border-emerald-500/10 hover:bg-emerald-500/5 transition-all text-main"
                                            >
                                                Gérer le Visa
                                            </button>
                                            <button 
                                                onClick={() => setShowPaymentModal(true)}
                                                className="btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 border border-emerald-500/10 hover:bg-emerald-500/5 transition-all text-main"
                                            >
                                                Encaisser Règlement
                                            </button>
                                            <a 
                                                href={`/dashboard?pilgrimId=${selectedPilgrim.id}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="btn-premium py-3.5 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-all shadow-lg hover:shadow-emerald-500/20 text-[#050605] font-black"
                                            >
                                                <Eye className="w-3.5 h-3.5" /> Voir comme pèlerin
                                            </a>
                                        </div>
                                    </div>

                                    {/* Alerte Pèlerin Non Affecté */}
                                    {!selectedPilgrim.group_id && (
                                        <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in">
                                            <div>
                                                <span className="text-amber-400 font-bold text-xs uppercase flex items-center gap-1.5">
                                                    ⚠️ Pèlerin inscrit sans groupe assigné
                                                </span>
                                                <p className="text-[11px] text-dim mt-0.5">
                                                    {selectedPilgrim.individual_flight_info?.requested_airport ? (
                                                        <>Aéroport : <strong>{selectedPilgrim.individual_flight_info.requested_airport}</strong> — Dates souhaitées : <strong>{selectedPilgrim.individual_flight_info.requested_dates || 'Non précisées'}</strong></>
                                                    ) : (
                                                        <>Ce pèlerin attend d&apos;être rattaché à un départ de groupe.</>
                                                    )}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 w-full sm:w-auto">
                                                <select
                                                    value={quickAssignGroupId}
                                                    onChange={(e) => setQuickAssignGroupId(e.target.value)}
                                                    className="bg-[#0b0e0c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-main outline-none"
                                                >
                                                    <option value="">Choisir un groupe...</option>
                                                    {groups.map(g => (
                                                        <option key={g.id} value={g.id}>{g.name}</option>
                                                    ))}
                                                </select>
                                                <button
                                                    type="button"
                                                    onClick={handleQuickAssignGroup}
                                                    disabled={!quickAssignGroupId}
                                                    className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#050605] font-black text-xs rounded-xl transition-colors shrink-0"
                                                >
                                                    Affecter
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Two-Column Detail Blocks */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        {/* Visa Status Block */}
                                        <div className="bg-emerald-500/5 p-6 rounded-3xl border border-emerald-500/10 space-y-4">
                                            <h4 className="text-xs font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                                <FileCheck className="w-4 h-4 text-emerald-500" /> Dossier & Documents
                                            </h4>
                                            <div className="space-y-2 text-xs">
                                                <div className="flex justify-between">
                                                    <span className="text-dim">Statut Visa :</span>
                                                    <span className="font-bold text-main">{selectedPilgrim.visa_status}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-dim">Check-in Pèlerin :</span>
                                                    <span className="font-bold text-main">{selectedPilgrim.checkin_done ? 'Prêt' : 'Non validé'}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-dim">Chambre Souhaitée :</span>
                                                    <span className="font-bold text-emerald-500 uppercase">
                                                        {selectedPilgrim.requested_room_type === 'SINGLE' ? 'Single' :
                                                         selectedPilgrim.requested_room_type === 'DOUBLE' ? 'Double' :
                                                         selectedPilgrim.requested_room_type === 'TRIPLE' ? 'Triple' :
                                                         selectedPilgrim.requested_room_type === 'QUADRUPLE' ? 'Quadruple' :
                                                         selectedPilgrim.requested_room_type === 'QUINTUPLE' ? 'Quintuple' :
                                                         selectedPilgrim.requested_room_type || 'Double'}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-dim">Petit Déjeuner :</span>
                                                    <span className={`font-bold uppercase ${selectedPilgrim.has_breakfast ? 'text-emerald-500' : 'text-dim/60'}`}>
                                                        {selectedPilgrim.has_breakfast ? 'Oui' : 'Non'}
                                                    </span>
                                                </div>
                                                {selectedPilgrim.visa_url && (
                                                    <div className="mt-3">
                                                        <a 
                                                            href={selectedPilgrim.visa_url} 
                                                            target="_blank" 
                                                            rel="noopener noreferrer"
                                                            className="text-emerald-500 font-bold hover:underline"
                                                        >
                                                            Visualiser le document Visa →
                                                        </a>
                                                    </div>
                                                )}
 
                                                {/* Uploaded Documents List */}
                                                <div className="border-t border-emerald-500/10 pt-3 mt-3 space-y-2">
                                                    <span className="font-bold text-main block uppercase text-[10px] tracking-wider mb-2">Documents du Pèlerin :</span>
                                                    {pilgrimDocs && pilgrimDocs.filter((doc: any) => doc.type !== 'INVOICE').length > 0 ? (
                                                        <div className="space-y-2">
                                                            {pilgrimDocs.filter((doc: any) => doc.type !== 'INVOICE').map((doc: any) => {
                                                                const labelMap: Record<string, string> = {
                                                                    PASSPORT: "Passeport",
                                                                    PHOTO: "Photo d'identité",
                                                                    RESIDENCE_PERMIT: "Titre de séjour"
                                                                };
                                                                return (
                                                                    <div key={doc.id} className="flex justify-between items-center bg-[#0b0f0d]/30 p-2.5 rounded-xl border border-emerald-500/5">
                                                                        <div className="min-w-0 flex-1 pr-2">
                                                                            <span className="font-bold text-main block text-[11px] truncate">{labelMap[doc.type] || doc.type}</span>
                                                                            <span className="text-dim text-[10px] opacity-75 truncate block">{doc.file_name}</span>
                                                                        </div>
                                                                        <div className="flex items-center gap-2 shrink-0">
                                                                            {doc.url ? (
                                                                                <a 
                                                                                    href={doc.url} 
                                                                                    target="_blank" 
                                                                                    rel="noopener noreferrer" 
                                                                                    className="btn-premium px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest block text-center"
                                                                                >
                                                                                    Ouvrir
                                                                                </a>
                                                                            ) : (
                                                                                <span className="text-dim text-[9px]">Lien expiré</span>
                                                                            )}
                                                                            <button 
                                                                                onClick={() => handleDeleteDocument(doc.id, doc.type)}
                                                                                className="p-1.5 text-red-500/40 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                                                                                title="Supprimer le document"
                                                                            >
                                                                                <Trash2 className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    ) : (
                                                        <span className="text-dim italic text-[11px] block">Aucun document chargé.</span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
 
                                        {/* Financial Calculator Block */}
                                        <div className="bg-emerald-500/5 p-6 rounded-3xl border border-emerald-500/10 space-y-4">
                                            <h4 className="text-xs font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                                <DollarSign className="w-4 h-4 text-emerald-500" /> Comptabilité Client
                                            </h4>
                                            <div className="space-y-2 text-xs">
                                                <div className="flex justify-between items-center gap-2">
                                                    <span className="text-dim">Total du Pack :</span>
                                                    <div className="flex items-center gap-1">
                                                        <input 
                                                            type="number" 
                                                            key={selectedPilgrim.id + '-' + tripPrice}
                                                            defaultValue={tripPrice} 
                                                            onBlur={async (e) => {
                                                                const val = parseFloat(e.target.value);
                                                                if (!isNaN(val) && val !== tripPrice) {
                                                                    const res = await updatePilgrimPackagePrice(selectedPilgrim.id, val);
                                                                    if (res.success) {
                                                                        setSelectedPilgrim((prev: any) => ({ ...prev, package_price: val }));
                                                                        const list = await getPilgrimsList({
                                                                            groupId: groupFilter || undefined,
                                                                            visaStatus: visaFilter || undefined
                                                                        });
                                                                        setPilgrims(list);
                                                                    } else {
                                                                        alert(res.error || "Erreur de mise à jour");
                                                                    }
                                                                }
                                                            }}
                                                            className="w-16 bg-[#0b0f0d]/40 border border-emerald-500/10 rounded px-1.5 py-0.5 text-right font-bold text-main focus:outline-none focus:border-emerald-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                                                        />
                                                        <span className="font-bold text-main">€</span>
                                                    </div>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-dim">Montant encaissé :</span>
                                                    <span className="font-bold text-emerald-500">{totalPaid} €</span>
                                                </div>
                                                <div className="flex justify-between border-t border-emerald-500/10 pt-2 font-bold text-sm">
                                                    <span className="text-main">Solde Restant :</span>
                                                    <span className={remainingBalance <= 0 ? "text-emerald-500" : "text-amber-500"}>
                                                        {remainingBalance} €
                                                    </span>
                                                </div>
 
                                                <div className="border-t border-emerald-500/10 pt-3 mt-3 space-y-2">
                                                    <span className="font-bold text-main block uppercase text-[10px] tracking-wider mb-2">Factures Transmises :</span>
                                                    {pilgrimDocs && pilgrimDocs.filter((doc: any) => doc.type === 'INVOICE').length > 0 ? (
                                                        <div className="space-y-2">
                                                            {pilgrimDocs.filter((doc: any) => doc.type === 'INVOICE').map((doc: any, idx: number) => (
                                                                <div key={doc.id} className="flex justify-between items-center bg-[#0b0f0d]/30 p-2.5 rounded-xl border border-emerald-500/5">
                                                                    <div className="min-w-0 flex-1 pr-2">
                                                                        <span className="font-bold text-main block text-[11px] truncate">Facture #{idx + 1}</span>
                                                                        <span className="text-dim text-[10px] opacity-75 truncate block">{doc.file_name}</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2 shrink-0">
                                                                        {doc.url ? (
                                                                            <a 
                                                                                href={doc.url} 
                                                                                target="_blank" 
                                                                                rel="noopener noreferrer" 
                                                                                className="btn-premium px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest block text-center"
                                                                            >
                                                                                Ouvrir
                                                                            </a>
                                                                        ) : (
                                                                            <span className="text-dim text-[9px]">Lien expiré</span>
                                                                        )}
                                                                        <button 
                                                                            onClick={() => handleDeleteDocument(doc.id, doc.type)}
                                                                            className="p-1.5 text-red-500/40 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                                                                            title="Supprimer la facture"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-dim italic text-[11px] block">Aucune facture transmise.</span>
                                                    )}
                                                    
                                                    {pilgrimDocs && pilgrimDocs.filter((doc: any) => doc.type === 'INVOICE').length < 10 && (
                                                        <div className="pt-2">
                                                            <label className="flex items-center justify-center gap-2 px-3 py-2 bg-[#0b0e0c] border border-emerald-500/30 hover:border-emerald-500 text-emerald-500 hover:text-white rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors">
                                                                <Upload className="w-3.5 h-3.5" />
                                                                <span>Uploader une Facture</span>
                                                                <input 
                                                                    type="file" 
                                                                    accept=".pdf,image/*" 
                                                                    className="hidden" 
                                                                    onChange={async (e) => {
                                                                        const file = e.target.files?.[0];
                                                                        if (!file) return;
                                                                        if (file.size > 5 * 1024 * 1024) {
                                                                            alert("Le fichier ne doit pas dépasser 5 Mo.");
                                                                            return;
                                                                        }
                                                                        const formData = new FormData();
                                                                        formData.append('file', file);
                                                                        formData.append('type', 'INVOICE');
                                                                        formData.append('targetUserId', selectedPilgrim.id);
                                                                        
                                                                        try {
                                                                            const { uploadDocument } = await import('@/lib/actions/documents');
                                                                            const res = await uploadDocument(formData);
                                                                            if (res.error) {
                                                                                alert(res.error);
                                                                            } else {
                                                                                alert("Facture ajoutée et notification envoyée !");
                                                                                handleSelectPilgrim(selectedPilgrim);
                                                                            }
                                                                        } catch (err: any) {
                                                                            console.error(err);
                                                                            alert("Erreur lors de l'upload de la facture");
                                                                        }
                                                                    }} 
                                                                />
                                                            </label>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Coordonnées & Facture d'Enrôlement Block */}
                                        <div className="bg-emerald-500/5 p-6 rounded-3xl border border-emerald-500/10 space-y-4 md:col-span-2">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-emerald-500/10 pb-3">
                                                <h4 className="text-xs font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                                    <Receipt className="w-4 h-4 text-emerald-500" /> Coordonnées & Facturation Enrôlement
                                                </h4>
                                                {selectedPilgrim.invoice_number && (
                                                    <span className="px-2.5 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full font-mono text-[10px] font-black tracking-wider">
                                                        Facture N° : {selectedPilgrim.invoice_number}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                                                {/* Colonne 1: Facturation & Vol */}
                                                <div className="space-y-2 bg-[#0b0f0d]/30 p-4 rounded-2xl border border-emerald-500/5">
                                                    <span className="text-dim uppercase text-[10px] font-bold block mb-1">Dossier de Voyage</span>
                                                    <div className="flex justify-between">
                                                        <span className="text-dim">N° Facture :</span>
                                                        <span className="font-mono font-bold text-amber-400">{selectedPilgrim.invoice_number || 'Non renseigné'}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-dim">Aéroport Souhaité :</span>
                                                        <span className="font-bold text-main">{selectedPilgrim.individual_flight_info?.requested_airport || 'N/A'}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-dim">Dates Demandées :</span>
                                                        <span className="font-bold text-main text-right">{selectedPilgrim.individual_flight_info?.requested_dates || 'N/A'}</span>
                                                    </div>
                                                </div>

                                                {/* Colonne 2: Domicile */}
                                                <div className="space-y-2 bg-[#0b0f0d]/30 p-4 rounded-2xl border border-emerald-500/5">
                                                    <span className="text-dim uppercase text-[10px] font-bold block mb-1">Adresse de Domicile</span>
                                                    <div className="space-y-1">
                                                        <div className="text-main font-semibold flex items-start gap-1.5">
                                                            <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                                            <span>{selectedPilgrim.address || 'Aucune adresse renseignée'}</span>
                                                        </div>
                                                        {(selectedPilgrim.postal_code || selectedPilgrim.city) && (
                                                            <div className="text-dim pl-5">
                                                                {selectedPilgrim.postal_code} {selectedPilgrim.city}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Colonne 3: Contact Direct */}
                                                <div className="space-y-2 bg-[#0b0f0d]/30 p-4 rounded-2xl border border-emerald-500/5">
                                                    <span className="text-dim uppercase text-[10px] font-bold block mb-1">Contact Direct</span>
                                                    <div className="flex justify-between items-center">
                                                        <span className="text-dim">Téléphone :</span>
                                                        <span className="font-bold text-main font-mono">{formatDisplayPhone(selectedPilgrim.phone) || 'Non renseigné'}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center">
                                                        <span className="text-dim">Email :</span>
                                                        <span className="text-main truncate max-w-[150px]" title={selectedPilgrim.email}>{selectedPilgrim.email || 'Non renseigné'}</span>
                                                    </div>
                                                    {selectedPilgrim.phone && (
                                                        <div className="pt-1">
                                                            <a
                                                                href={getWhatsAppUrl(selectedPilgrim.phone, `Salam Alaykoum ${selectedPilgrim.first_name}, concernant votre dossier de voyage Omra (Facture ${selectedPilgrim.invoice_number || ''}).`)}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="w-full py-1.5 px-3 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                                                            >
                                                                <MessageCircle className="w-3.5 h-3.5" />
                                                                <span>Contacter sur WhatsApp</span>
                                                            </a>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Ledger Registry / Payments Table */}
                                    <div className="space-y-4">
                                        <h4 className="text-xs font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                            <CreditCard className="w-4 h-4 text-emerald-500" /> Registre Ledger des Règlements
                                        </h4>
                                        {payments.length === 0 ? (
                                            <p className="text-xs text-dim italic">Aucune transaction enregistrée pour ce pèlerin.</p>
                                        ) : (
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-left border-collapse text-xs">
                                                    <thead>
                                                        <tr className="border-b border-emerald-500/10 text-dim">
                                                            <th className="pb-2 font-bold uppercase tracking-wider">Date</th>
                                                            <th className="pb-2 font-bold uppercase tracking-wider">Montant</th>
                                                            <th className="pb-2 font-bold uppercase tracking-wider">Méthode</th>
                                                            <th className="pb-2 font-bold uppercase tracking-wider">Référence</th>
                                                            <th className="pb-2 font-bold uppercase tracking-wider">Statut</th>
                                                            <th className="pb-2 font-bold uppercase tracking-wider">Justificatif</th>
                                                            <th className="pb-2 font-bold uppercase tracking-wider text-right">Actions</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {payments.map((pay) => (
                                                            <tr key={pay.id} className="border-b border-emerald-500/5 text-main">
                                                                <td className="py-2.5">{new Date(pay.created_at).toLocaleDateString('fr-FR')}</td>
                                                                <td className="py-2.5 font-bold">{pay.amount} €</td>
                                                                <td className="py-2.5 font-mono">{pay.method}</td>
                                                                <td className="py-2.5 text-dim">{pay.reference || '-'}</td>
                                                                <td className="py-2.5">
                                                                    {pay.status === 'COMPLETED' ? (
                                                                        <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded text-[9px] font-black uppercase inline-flex items-center gap-1">
                                                                            <Check className="w-2.5 h-2.5" /> Validé
                                                                        </span>
                                                                    ) : pay.status === 'PENDING' ? (
                                                                        <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded text-[9px] font-black uppercase inline-flex items-center gap-1 animate-pulse">
                                                                            <Clock className="w-2.5 h-2.5" /> En attente
                                                                        </span>
                                                                    ) : (
                                                                        <div className="space-y-0.5">
                                                                            <span className="bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded text-[9px] font-black uppercase inline-flex items-center gap-1">
                                                                                <XCircle className="w-2.5 h-2.5" /> Non validé
                                                                            </span>
                                                                            {pay.admin_notes && (
                                                                                <p className="text-[9px] text-red-400/80 italic max-w-[140px] truncate" title={pay.admin_notes}>
                                                                                    {pay.admin_notes}
                                                                                </p>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td className="py-2.5">
                                                                    {pay.proof_path ? (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleViewPaymentProof(pay.proof_path, pay.id)}
                                                                            disabled={viewingProofId === pay.id}
                                                                            className="text-emerald-400 hover:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1 hover:underline cursor-pointer"
                                                                        >
                                                                            {viewingProofId === pay.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
                                                                            <span>Reçu</span>
                                                                        </button>
                                                                    ) : (
                                                                        <span className="text-dim/40 italic text-[10px]">-</span>
                                                                    )}
                                                                </td>
                                                                <td className="py-2.5 text-right space-x-1.5">
                                                                    {pay.status === 'PENDING' && (
                                                                        <>
                                                                            <button
                                                                                onClick={() => handleApprovePayment(pay.id)}
                                                                                disabled={paymentActionLoading === pay.id}
                                                                                className="p-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-all inline-block cursor-pointer"
                                                                                title="Valider l'encaissement"
                                                                            >
                                                                                <Check className="w-3.5 h-3.5" />
                                                                            </button>
                                                                            <button
                                                                                onClick={() => handleOpenRejectModal({
                                                                                    ...pay,
                                                                                    pilgrim_name: `${selectedPilgrim?.first_name || ''} ${selectedPilgrim?.family_name || ''}`.trim() || 'Pèlerin'
                                                                                })}
                                                                                disabled={paymentActionLoading === pay.id}
                                                                                className="p-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-all inline-block cursor-pointer"
                                                                                title="Refuser avec motif"
                                                                            >
                                                                                <XCircle className="w-3.5 h-3.5" />
                                                                            </button>
                                                                        </>
                                                                    )}
                                                                    <button 
                                                                        onClick={() => handleEditPayment(pay)}
                                                                        className="p-1 text-emerald-500 hover:bg-emerald-500/10 rounded-lg transition-all inline-block"
                                                                        title="Modifier"
                                                                    >
                                                                        <Edit className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button 
                                                                        onClick={() => handleDeletePayment(pay.id)}
                                                                        className="p-1 text-red-500 hover:bg-red-500/10 rounded-lg transition-all inline-block"
                                                                        title="Supprimer"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>

                                    {/* Membres de la Famille & Accompagnateurs */}
                                    <div className="space-y-4 pt-6 border-t border-emerald-500/10">
                                        <h4 className="text-xs font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                            <Users className="w-4 h-4 text-emerald-500" /> Famille & Accompagnateurs
                                        </h4>
                                        <div className="bg-emerald-500/[0.02] border border-emerald-500/10 rounded-3xl p-6 space-y-6">
                                            <p className="text-xs text-dim m-0">
                                                Liez d'autres pèlerins à ce dossier pour regrouper les membres d'une même famille ou les accompagnateurs.
                                            </p>

                                            {/* Linked Family Members */}
                                            {linkedFamilyMembers.length === 0 ? (
                                                <p className="text-xs text-dim italic m-0">Aucun membre de la famille lié à ce pèlerin.</p>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    <span className="text-[9px] font-black uppercase tracking-[0.15em] text-emerald-500">Membres rattachés</span>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {linkedFamilyMembers.map((member: any) => (
                                                            <div key={member.id} className="flex justify-between items-center bg-white/5 border border-emerald-500/10 rounded-2xl p-4">
                                                                <div>
                                                                    <p className="text-xs font-bold text-main uppercase">{member.first_name} {member.family_name}</p>
                                                                    <p className="text-[9px] text-dim uppercase tracking-wider mt-0.5">{member.group_name}</p>
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleUnlinkFamilyMember(member.id)}
                                                                    className="text-red-500 hover:text-red-600 font-bold text-[10px] uppercase tracking-wider"
                                                                >
                                                                    Retirer
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {/* Link Form */}
                                            <div className="space-y-3 pt-4 border-t border-emerald-500/10">
                                                <span className="text-[9px] font-black uppercase tracking-[0.15em] text-emerald-500">Lier un nouveau membre</span>
                                                <div className="flex flex-col sm:flex-row gap-3 items-end">
                                                    <div className="flex-1 w-full space-y-1">
                                                        <input 
                                                            type="text" 
                                                            placeholder="Rechercher par nom..." 
                                                            value={familySearchText}
                                                            onChange={(e) => setFamilySearchText(e.target.value)}
                                                            className="w-full bg-[#0b0f0d]/40 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500" 
                                                        />
                                                        <select
                                                            value={selectedFamilyMemberId}
                                                            onChange={(e) => setSelectedFamilyMemberId(e.target.value)}
                                                            className="w-full bg-[#0b0f0d]/90 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500 mt-1"
                                                        >
                                                            <option value="">-- Choisir un pèlerin à lier --</option>
                                                            {eligiblePilgrimsToLink
                                                                .filter((p: any) => {
                                                                    if (!familySearchText.trim()) return true;
                                                                    const searchWords = familySearchText.toLowerCase().trim().split(/\s+/);
                                                                    const targetStr = `${p.first_name || ''} ${p.family_name || ''} ${p.email || ''}`.toLowerCase();
                                                                    return searchWords.every(word => targetStr.includes(word));
                                                                })
                                                                .map((p: any) => {
                                                                    const isLinkedToOther = p.family_head_id && p.family_head_id !== selectedPilgrim?.id;
                                                                    const headPilgrim = isLinkedToOther ? pilgrimPool.find((hp: any) => hp.id === p.family_head_id) : null;
                                                                    const headInfo = headPilgrim ? ` (Lié à ${headPilgrim.first_name} ${headPilgrim.family_name})` : isLinkedToOther ? ' (Déjà lié)' : '';
                                                                    return (
                                                                        <option key={p.id} value={p.id}>
                                                                            {(p.first_name || '').toUpperCase()} {(p.family_name || '').toUpperCase()} ({p.group_name || 'Sans groupe'}){headInfo}
                                                                        </option>
                                                                    );
                                                                })
                                                            }
                                                        </select>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={handleLinkFamilyMember}
                                                        disabled={!selectedFamilyMemberId}
                                                        className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-black uppercase tracking-widest text-[10px] py-3 px-6 rounded-2xl transition-all"
                                                    >
                                                        Lier au dossier
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Choix des Hôtels Individuels */}
                                    <div className="space-y-4 pt-6 border-t border-emerald-500/10">
                                        <h4 className="text-xs font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                            <Hotel className="w-4 h-4 text-emerald-500" /> Choix des Hôtels Individuels
                                        </h4>
                                        <div className="bg-emerald-500/[0.02] border border-emerald-500/10 rounded-3xl p-6 space-y-6">
                                            <p className="text-xs text-dim m-0">
                                                Sélectionnez individuellement les hôtels de Makkah et Médine pour ce pèlerin. Ces hôtels écrasent la configuration par défaut du groupe.
                                            </p>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                {/* Makkah Hotel Dropdown */}
                                                <div>
                                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Hôtel Makkah</label>
                                                    <select 
                                                        value={makkahHotelId}
                                                        onChange={(e) => setMakkahHotelId(e.target.value)}
                                                        className="w-full bg-[#0b0f0d]/40 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500"
                                                    >
                                                        <option value="" className="bg-[#0b0e0c] text-main">-- Par défaut (Hôtel du groupe) --</option>
                                                        {dbHotels
                                                            .filter(h => h.city === 'MAKKAH')
                                                            .map(h => (
                                                                <option key={h.id} value={h.id} className="bg-[#0b0e0c] text-main">{h.name}</option>
                                                            ))
                                                        }
                                                    </select>
                                                </div>

                                                {/* Madinah Hotel Dropdown */}
                                                <div>
                                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Hôtel Médine</label>
                                                    <select 
                                                        value={madinahHotelId}
                                                        onChange={(e) => setMadinahHotelId(e.target.value)}
                                                        className="w-full bg-[#0b0f0d]/40 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500"
                                                    >
                                                        <option value="" className="bg-[#0b0e0c] text-main">-- Par défaut (Hôtel du groupe) --</option>
                                                        {dbHotels
                                                            .filter(h => h.city === 'MADINAH')
                                                            .map(h => (
                                                                <option key={h.id} value={h.id} className="bg-[#0b0e0c] text-main">{h.name}</option>
                                                            ))
                                                        }
                                                    </select>
                                                </div>
                                            </div>

                                            <div className="flex justify-end pt-2">
                                                <button
                                                    type="button"
                                                    onClick={handleSaveHotelInfo}
                                                    className="w-full sm:w-auto bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase tracking-widest text-[10px] py-3 px-6 rounded-2xl transition-all shadow-lg hover:shadow-emerald-500/20"
                                                >
                                                    Enregistrer les Hôtels
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Détails du Vol & Bagages */}
                                    <div className="space-y-4 pt-6 border-t border-emerald-500/10">
                                        <h4 className="text-xs font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                            <Plane className="w-4 h-4 text-emerald-500" /> Détails des Vols & Bagages
                                        </h4>
                                        <div className="bg-emerald-500/[0.02] border border-emerald-500/10 rounded-3xl p-6 space-y-6">
                                            {/* AI Flight Assistant Widget */}
                                            <div className="bg-emerald-500/[0.03] border border-emerald-500/10 rounded-2xl p-5 space-y-4">
                                                <div className="flex flex-wrap items-center justify-between gap-4">
                                                    <div>
                                                        <h5 className="text-[10px] font-black uppercase tracking-widest text-emerald-500 flex items-center gap-2">
                                                            <Brain className="w-3.5 h-3.5 animate-pulse" /> Assistant IA Remplissage de Vols
                                                        </h5>
                                                        <p className="text-[11px] text-dim m-0 mt-1">Extraire les vols automatiquement depuis vos documents ou du texte brut.</p>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        <label className="flex items-center gap-2 px-5 py-3 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-2xl text-[10px] font-black uppercase tracking-widest text-emerald-500 hover:text-emerald-400 cursor-pointer transition-all">
                                                            {ocrLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                                                            <span>{ocrLoading ? "Analyse..." : "Assistant OCR (PDF/Capture)"}</span>
                                                            <input 
                                                                type="file" 
                                                                accept="application/pdf,image/*" 
                                                                onChange={handleOcrUpload} 
                                                                className="hidden" 
                                                                disabled={ocrLoading}
                                                            />
                                                        </label>

                                                        <button
                                                            type="button"
                                                            onClick={() => setShowTextAiArea(!showTextAiArea)}
                                                            className="flex items-center gap-2 px-5 py-3 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded-2xl text-[10px] font-black uppercase tracking-widest text-amber-500 hover:text-amber-400 transition-all"
                                                        >
                                                            <Brain className="w-3.5 h-3.5" />
                                                            <span>Assistant Texte IA</span>
                                                        </button>
                                                    </div>
                                                </div>

                                                {showTextAiArea && (
                                                    <div className="bg-[#0b0f0d]/50 p-4 rounded-2xl border border-emerald-500/10 space-y-3 animate-in slide-in-from-top duration-200">
                                                        <textarea
                                                            placeholder="Collez ici le plan de vol brut (ex: e-mail, SMS, plan de vol de l'agence)..."
                                                            value={textToParse}
                                                            onChange={(e) => setTextToParse(e.target.value)}
                                                            className="w-full min-h-[100px] bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-main outline-none focus:border-emerald-500 transition-all [color-scheme:dark]"
                                                        />
                                                        <div className="flex justify-end gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setShowTextAiArea(false);
                                                                    setTextToParse('');
                                                                }}
                                                                className="px-4 py-2 border border-white/10 hover:bg-white/5 text-dim rounded-xl text-[9px] font-black uppercase tracking-widest"
                                                            >
                                                                Annuler
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={handleTextAiParse}
                                                                disabled={textLoading}
                                                                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-black uppercase tracking-widest text-[9px] rounded-xl transition-all"
                                                            >
                                                                {textLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Brain className="w-3 h-3" />}
                                                                <span>{textLoading ? "Analyse..." : "Extraire les Vols"}</span>
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            <p className="text-xs text-dim m-0">
                                                Renseignez manuellement ou via l'assistant ci-dessus les différents segments de vol (escales) du pèlerin ainsi que les options de bagages allouées.
                                            </p>

                                            {/* Code PNR */}
                                            <div className="bg-white/[0.02] border border-emerald-500/5 rounded-2xl p-4 space-y-2">
                                                <label className="block text-[10px] font-bold uppercase tracking-wider text-emerald-400">Code de Réservation / PNR</label>
                                                <input 
                                                    type="text" 
                                                    placeholder="Ex: ABC12D, DXB89Q..."
                                                    value={pnr} 
                                                    onChange={(e) => setPnr(e.target.value.toUpperCase())}
                                                    className="w-full max-w-xs bg-white/5 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500 uppercase font-mono tracking-wider" 
                                                />
                                                <p className="text-[9px] text-dim m-0 italic">Code de référence de la réservation de vol (6 caractères alphanumériques).</p>
                                            </div>

                                            {/* Flight Segments List */}
                                            <div className="space-y-6">
                                                {flights.map((flight, idx) => (
                                                    <div key={idx} className="bg-white/[0.02] border border-emerald-500/5 rounded-2xl p-4 space-y-4 relative">
                                                        <div className="flex justify-between items-center pb-2 border-b border-emerald-500/5">
                                                            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500">
                                                                Segment #{idx + 1} {idx === 0 ? "(Départ principal)" : `(Escale #${idx})`}
                                                            </span>
                                                            {flights.length > 1 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRemoveFlightSegment(idx)}
                                                                    className="text-red-400 hover:text-red-500 text-[10px] font-bold uppercase tracking-wider"
                                                                >
                                                                    Supprimer
                                                                </button>
                                                            )}
                                                        </div>

                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                            <div>
                                                                <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Compagnie Aérienne</label>
                                                                <input 
                                                                    type="text" 
                                                                    placeholder="Ex: Turkish Airlines, Pegasus..."
                                                                    value={flight.airline || ''} 
                                                                    onChange={(e) => handleFlightSegmentChange(idx, 'airline', e.target.value)}
                                                                    className="w-full bg-white/5 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500" 
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Numéro de Vol</label>
                                                                <input 
                                                                    type="text" 
                                                                    placeholder="Ex: TK1822, PC1130..."
                                                                    value={flight.flight_number || ''} 
                                                                    onChange={(e) => handleFlightSegmentChange(idx, 'flight_number', e.target.value)}
                                                                    className="w-full bg-white/5 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500" 
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Aéroport de Départ (IATA)</label>
                                                                <input 
                                                                    type="text" 
                                                                    placeholder="Ex: CDG, IST..."
                                                                    value={flight.departure_airport || ''} 
                                                                    onChange={(e) => handleFlightSegmentChange(idx, 'departure_airport', e.target.value)}
                                                                    className="w-full bg-white/5 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500" 
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Aéroport d'Arrivée (IATA)</label>
                                                                <input 
                                                                    type="text" 
                                                                    placeholder="Ex: IST, JED..."
                                                                    value={flight.arrival_airport || ''} 
                                                                    onChange={(e) => handleFlightSegmentChange(idx, 'arrival_airport', e.target.value)}
                                                                    className="w-full bg-white/5 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500" 
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Date & Heure Départ</label>
                                                                <input 
                                                                    type="datetime-local" 
                                                                    value={flight.departure_time ? flight.departure_time.slice(0, 16) : ''} 
                                                                    onChange={(e) => handleFlightSegmentChange(idx, 'departure_time', e.target.value)}
                                                                    className="w-full bg-white/5 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500" 
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="block text-[10px] font-bold uppercase tracking-wider text-dim mb-1">Date & Heure Arrivée</label>
                                                                <input 
                                                                    type="datetime-local" 
                                                                    value={flight.arrival_time ? flight.arrival_time.slice(0, 16) : ''} 
                                                                    onChange={(e) => handleFlightSegmentChange(idx, 'arrival_time', e.target.value)}
                                                                    className="w-full bg-white/5 border border-emerald-500/10 rounded-xl px-3 py-2 text-xs text-main focus:outline-none focus:border-emerald-500" 
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}

                                                <div className="flex justify-start">
                                                    <button
                                                        type="button"
                                                        onClick={handleAddFlightSegment}
                                                        className="flex items-center gap-1.5 px-4 py-2 border border-emerald-500/20 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-400 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all"
                                                    >
                                                        + Ajouter une escale / vol
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Politique de Bagages */}
                                            <div className="space-y-4 pt-6 border-t border-emerald-500/10">
                                                <span className="text-[9px] font-black uppercase tracking-[0.15em] text-emerald-500">Politique de Bagages</span>
                                                
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                    {/* Soute */}
                                                    <div className="bg-[#0b0f0d]/30 border border-emerald-500/5 rounded-2xl p-4 space-y-3">
                                                        <label className="block text-[10px] font-bold uppercase tracking-wider text-emerald-400">Bagage en Soute</label>
                                                        <p className="text-[9px] text-dim m-0 leading-relaxed italic">Grande valise voyageant en soute d'avion.</p>
                                                        <div className="grid grid-cols-3 gap-1">
                                                            {['Aucun', '10kg', '12kg', '15kg', '20kg', '23kg', '25kg'].map((w) => (
                                                                <button
                                                                    key={w}
                                                                    type="button"
                                                                    onClick={() => setBaggageSoute(w === 'Aucun' ? '' : w)}
                                                                    className={`py-1.5 text-[9px] font-bold rounded-lg border text-center transition-all ${
                                                                        (w === 'Aucun' && !baggageSoute) || baggageSoute === w
                                                                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                                                            : 'bg-white/5 border-white/5 text-dim hover:bg-white/10 hover:text-main'
                                                                    }`}
                                                                >
                                                                    {w}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {/* Cabine (Petite valise) */}
                                                    <div className="bg-[#0b0f0d]/30 border border-emerald-500/5 rounded-2xl p-4 space-y-3">
                                                        <label className="block text-[10px] font-bold uppercase tracking-wider text-emerald-400">Bagage Cabine (Petite Valise)</label>
                                                        <p className="text-[9px] text-dim m-0 leading-relaxed italic">Petite valise trolley autorisée dans les coffres cabines.</p>
                                                        <div className="grid grid-cols-2 gap-1">
                                                            {['Aucun', '7kg', '8kg', '10kg'].map((w) => (
                                                                <button
                                                                    key={w}
                                                                    type="button"
                                                                    onClick={() => setBaggageCabine(w === 'Aucun' ? '' : w)}
                                                                    className={`py-1.5 text-[9px] font-bold rounded-lg border text-center transition-all ${
                                                                        (w === 'Aucun' && !baggageCabine) || baggageCabine === w
                                                                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                                                            : 'bg-white/5 border-white/5 text-dim hover:bg-white/10 hover:text-main'
                                                                    }`}
                                                                >
                                                                    {w}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {/* Bagage à main (Simple sac) */}
                                                    <div className="bg-[#0b0f0d]/30 border border-emerald-500/5 rounded-2xl p-4 space-y-3">
                                                        <label className="block text-[10px] font-bold uppercase tracking-wider text-emerald-400">Sac à Main (Sous le siège)</label>
                                                        <p className="text-[9px] text-dim m-0 leading-relaxed italic">Sac à dos ou sac à main voyageant sous le siège.</p>
                                                        <div className="grid grid-cols-2 gap-1">
                                                            {['Aucun', '3kg', '10kg'].map((w) => (
                                                                <button
                                                                    key={w}
                                                                    type="button"
                                                                    onClick={() => setBaggageMain(w === 'Aucun' ? '' : w)}
                                                                    className={`py-1.5 text-[9px] font-bold rounded-lg border text-center transition-all ${
                                                                        (w === 'Aucun' && !baggageMain) || baggageMain === w
                                                                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                                                            : 'bg-white/5 border-white/5 text-dim hover:bg-white/10 hover:text-main'
                                                                    }`}
                                                                >
                                                                    {w}
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex justify-end pt-2">
                                                <button
                                                    type="button"
                                                    onClick={handleSaveFlightInfo}
                                                    className="w-full sm:w-auto bg-emerald-500 hover:bg-emerald-600 text-white font-black uppercase tracking-widest text-[10px] py-3 px-6 rounded-2xl transition-all shadow-lg hover:shadow-emerald-500/20"
                                                >
                                                    Enregistrer le Vol et Bagages
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action de suppression critique tout en bas */}
                                    <div className="pt-8 border-t border-red-500/10 flex justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setShowDeleteModal(true)}
                                            className="bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 hover:border-red-500 font-black uppercase tracking-widest text-[10px] py-3.5 px-6 rounded-2xl transition-all shadow-lg hover:shadow-red-500/10 flex items-center gap-2"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                            delete
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="glass p-12 rounded-[2.5rem] border-emerald-500/5 text-center flex flex-col items-center justify-center min-h-[40vh]">
                                    <User className="w-12 h-12 text-dim opacity-30 mb-4" />
                                    <h3 className="font-bold text-main uppercase">Aucun Pèlerin Sélectionné</h3>
                                    <p className="text-xs text-dim max-w-xs mt-1">Choisissez un pèlerin dans la liste latérale pour consulter sa fiche comptable, ses vols et gérer son dossier visa.</p>
                                </div>
                            )}
                        </div>
                    </div>
                </>
            ) : activeView === 'requests' ? (
                <div className="glass p-8 rounded-[2.5rem] border-emerald-500/5 space-y-6">
                    <h3 className="text-sm font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                        <Users className="w-4 h-4 text-emerald-500 animate-pulse" /> Demandes de renseignement en attente ({requests.length})
                    </h3>
                    
                    {loading ? (
                        <div className="flex justify-center items-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                        </div>
                    ) : requests.length === 0 ? (
                        <p className="text-center text-dim text-sm italic py-12">Aucune demande en attente.</p>
                    ) : (
                        <div className="overflow-x-auto animate-in fade-in duration-500">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="border-b border-emerald-500/10 text-dim">
                                        <th className="pb-3 font-bold uppercase tracking-wider">Date</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Nom & Prénom</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">E-mail</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Téléphone</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Genre</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Départ ciblé</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Ancien Client</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Fidélité</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Message</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {requests.map((req) => {
                                        const displayPhone = formatDisplayPhone(req.phone);
                                        const whatsappUrl = getWhatsAppUrl(req.phone, `Salam alaykoum ${req.first_name}, c'est l'équipe Nusuk Alsalam concernant votre demande.`);
                                        const isPlaceholderEmail = Boolean(req.email && (req.email.endsWith('@devis.nusukalsalam.local') || req.email.endsWith('@devis.nusukalsalam.local')));
                                        const cleanMailto = req.email ? req.email.replace(/\+(devis|frat)[a-f0-9]+@/i, '@') : '';
                                        const msgUpper = (req.message || '').toUpperCase();
                                        const isVehicleLead = msgUpper.includes('LOCATION VÉHICULE');
                                        const isStayLead = msgUpper.includes('SÉJOUR MUSLIM-FRIENDLY');
                                        const isHajjLead = msgUpper.includes('DEVIS HAJJ');
                                        const isOmraLead = msgUpper.includes('DEVIS OMRA');
                                        return (
                                            <tr key={req.id} className="border-b border-emerald-500/5 text-main hover:bg-emerald-500/[0.02] transition-colors">
                                                <td className="py-4">{new Date(req.created_at).toLocaleDateString('fr-FR')}</td>
                                                <td className="py-4 font-bold uppercase">{req.family_name} {req.first_name}</td>
                                                <td className="py-4 font-mono text-dim">
                                                    {isPlaceholderEmail ? (
                                                        <span className="italic text-dim/60 text-[10px]">WhatsApp uniquement</span>
                                                    ) : (
                                                        cleanMailto
                                                    )}
                                                </td>
                                                <td className="py-4 font-medium">{displayPhone || req.phone || '-'}</td>
                                                <td className="py-4">{req.gender === 'M' ? 'Homme' : 'Femme'}</td>
                                                <td className="py-4 text-emerald-500 font-bold">
                                                    {req.groups?.name || (isVehicleLead ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase tracking-wider">
                                                            Véhicule KSA
                                                        </span>
                                                    ) : isStayLead ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase tracking-wider">
                                                            Séjour Muslim-Friendly
                                                        </span>
                                                    ) : isHajjLead ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase tracking-wider">
                                                            Devis Hajj
                                                        </span>
                                                    ) : isOmraLead ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-black uppercase tracking-wider">
                                                            Devis Omra
                                                        </span>
                                                    ) : (
                                                        <span className="text-dim/40 italic">Tous départs</span>
                                                    ))}
                                                </td>
                                                <td className="py-4">
                                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${req.is_former_client ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/5 text-dim'}`}>
                                                        {req.is_former_client ? 'Oui' : 'Non'}
                                                    </span>
                                                </td>
                                                <td className="py-4">
                                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${req.wants_loyalty_benefits ? 'bg-amber-500/10 text-amber-400' : 'bg-white/5 text-dim'}`}>
                                                        {req.wants_loyalty_benefits ? 'Oui' : 'Non'}
                                                    </span>
                                                </td>
                                                <td className="py-4 max-w-[280px] whitespace-pre-wrap break-words text-[11px] leading-relaxed text-dim/80" title={req.message}>
                                                    {req.message || <span className="text-dim/40 italic">Aucun message</span>}
                                                </td>
                                                <td className="py-4 text-right flex justify-end gap-1.5">
                                                    {req.phone && (
                                                        <>
                                                            {whatsappUrl && (
                                                                <a
                                                                    href={whatsappUrl}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="p-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-xl transition-all"
                                                                    title={`Contacter ${displayPhone} sur WhatsApp`}
                                                                >
                                                                    <MessageCircle className="w-3.5 h-3.5" />
                                                                </a>
                                                            )}
                                                            <a
                                                                href={`tel:${req.phone}`}
                                                                className="p-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 rounded-xl transition-all"
                                                                title="Appeler par téléphone"
                                                            >
                                                                <Phone className="w-3.5 h-3.5" />
                                                            </a>
                                                        </>
                                                    )}
                                                    {!isPlaceholderEmail && cleanMailto && (
                                                        <a
                                                            href={`mailto:${cleanMailto}`}
                                                            className="p-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 rounded-xl transition-all"
                                                            title="Envoyer un e-mail"
                                                        >
                                                            <Mail className="w-3.5 h-3.5" />
                                                        </a>
                                                    )}
                                                    <button
                                                        onClick={() => {
                                                            if (confirm("Marquer cette demande comme traitée ? (Ses données seront conservées et archivées dans votre base de données)")) {
                                                                handleRejectRequest(req.id);
                                                            }
                                                        }}
                                                        className="px-3 py-1.5 bg-white/5 hover:bg-emerald-500/20 hover:text-emerald-400 text-dim rounded-xl text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer"
                                                        title="Marquer comme traité"
                                                    >
                                                        Traité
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
            ) : activeView === 'payments' ? (
                <div className="glass p-8 rounded-[2.5rem] border-emerald-500/5 space-y-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                                <CreditCard className="w-4 h-4 text-amber-500 animate-pulse" /> 
                                Règlements Pèlerins à Pointer & Valider ({pendingPayments.length})
                            </h3>
                            <p className="text-dim text-xs mt-1">
                                Vérifiez la bonne réception des fonds sur le compte bancaire avant de valider l'encaissement.
                            </p>
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex justify-center items-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                        </div>
                    ) : pendingPayments.length === 0 ? (
                        <div className="text-center py-16 space-y-3">
                            <CheckCircle2 className="w-12 h-12 text-emerald-500/40 mx-auto" />
                            <p className="text-main font-bold text-sm">Tous les paiements sont à jour !</p>
                            <p className="text-dim text-xs italic m-0">
                                Aucun règlement n'est en attente de pointage bancaire pour le moment.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto animate-in fade-in duration-500">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="border-b border-emerald-500/10 text-dim">
                                        <th className="pb-3 font-bold uppercase tracking-wider">Date</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Pèlerin</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Contact</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Groupe</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Montant</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Mode</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Référence</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Justificatif</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider text-right">Actions Agence</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pendingPayments.map((pay) => {
                                        const displayPhone = formatDisplayPhone(pay.pilgrim_phone);
                                        const whatsappUrl = pay.pilgrim_phone ? getWhatsAppUrl(pay.pilgrim_phone, `Salam alaykoum ${pay.pilgrim_name}, c'est l'équipe Nusuk Alsalam concernant votre règlement de ${pay.amount} €.`) : null;
                                        const isActionLoading = paymentActionLoading === pay.id;

                                        return (
                                            <tr key={pay.id} className="border-b border-emerald-500/5 text-main hover:bg-emerald-500/[0.02] transition-colors">
                                                <td className="py-4 whitespace-nowrap">
                                                    {new Date(pay.created_at).toLocaleDateString('fr-FR', {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric'
                                                    })}
                                                </td>
                                                <td className="py-4">
                                                    <p className="font-bold uppercase text-main">{pay.pilgrim_name}</p>
                                                    <p className="text-[10px] text-dim font-mono">{pay.pilgrim_email || '-'}</p>
                                                </td>
                                                <td className="py-4">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-medium">{displayPhone || pay.pilgrim_phone || '-'}</span>
                                                        {pay.pilgrim_phone && whatsappUrl && (
                                                            <a
                                                                href={whatsappUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="p-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 rounded-lg transition-all"
                                                                title="WhatsApp direct"
                                                            >
                                                                <MessageCircle className="w-3 h-3" />
                                                            </a>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-4 text-emerald-500 font-bold">
                                                    {pay.group_name}
                                                </td>
                                                <td className="py-4 font-black text-sm text-amber-400">
                                                    {Number(pay.amount).toLocaleString('fr-FR')} €
                                                </td>
                                                <td className="py-4">
                                                    <span className="font-mono text-[9px] uppercase px-2 py-0.5 rounded bg-white/5 text-dim">
                                                        {pay.method === 'TRANSFER' ? 'Virement' : pay.method === 'CASH' ? 'Espèces' : pay.method === 'CHECK' ? 'Chèque' : pay.method}
                                                    </span>
                                                </td>
                                                <td className="py-4 text-dim max-w-[140px] truncate" title={pay.reference || ''}>
                                                    {pay.reference || '-'}
                                                </td>
                                                <td className="py-4">
                                                    {pay.proof_path ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleViewPaymentProof(pay.proof_path, pay.id)}
                                                            disabled={viewingProofId === pay.id}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-emerald-500/20 text-emerald-400 text-[10px] font-bold uppercase tracking-wider transition-all border border-white/5 cursor-pointer disabled:opacity-50"
                                                        >
                                                            {viewingProofId === pay.id ? (
                                                                <Loader2 className="w-3 h-3 animate-spin" />
                                                            ) : (
                                                                <FileText className="w-3 h-3" />
                                                            )}
                                                            <span>Voir Reçu</span>
                                                        </button>
                                                    ) : (
                                                        <span className="text-dim/40 italic text-[10px]">Aucun fichier</span>
                                                    )}
                                                </td>
                                                <td className="py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleApprovePayment(pay.id)}
                                                            disabled={isActionLoading}
                                                            className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                                                            title="Confirmer la bonne réception des fonds sur le compte bancaire"
                                                        >
                                                            {isActionLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                                                            <span>Valider l'encaissement</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenRejectModal(pay)}
                                                            disabled={isActionLoading}
                                                            className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
                                                            title="Refuser avec motif"
                                                        >
                                                            Refuser
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            ) : (
                <div className="glass p-8 rounded-[2.5rem] border-emerald-500/5 space-y-6">
                    <h3 className="text-sm font-black uppercase tracking-wider text-main flex items-center gap-2 m-0">
                        <ShieldAlert className="w-4 h-4 text-red-500 animate-pulse" /> Urgences & SOS Pèlerins ({assistanceRequests.length})
                    </h3>

                    {loading ? (
                        <div className="flex justify-center items-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
                        </div>
                    ) : assistanceRequests.length === 0 ? (
                        <p className="text-center text-dim text-sm italic py-12">Aucune alerte d'assistance enregistrée.</p>
                    ) : (
                        <div className="overflow-x-auto animate-in fade-in duration-500">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="border-b border-emerald-500/10 text-dim">
                                        <th className="pb-3 font-bold uppercase tracking-wider">Statut</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Date & Heure</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Pèlerin / Groupe</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Catégorie</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Priorité</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider">Message</th>
                                        <th className="pb-3 font-bold uppercase tracking-wider text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {assistanceRequests.map((req: any) => (
                                        <tr key={req.id} className={`border-b border-emerald-500/5 hover:bg-emerald-500/[0.02] transition-colors ${req.status === 'CLOSED' ? 'opacity-50' : ''}`}>
                                            <td className="py-4">
                                                {req.status === 'OPEN' ? (
                                                    <span className="flex items-center gap-1.5 text-red-500 font-bold uppercase tracking-widest text-[9px]">
                                                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse outline outline-4 outline-red-500/10" />
                                                        En cours
                                                    </span>
                                                ) : (
                                                    <span className="flex items-center gap-1.5 text-emerald-500 font-bold uppercase tracking-widest text-[9px]">
                                                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                                        Résolu
                                                    </span>
                                                )}
                                            </td>
                                            <td className="py-4 text-dim font-mono">
                                                {new Date(req.created_at).toLocaleString('fr-FR', {
                                                    day: '2-digit',
                                                    month: '2-digit',
                                                    hour: '2-digit',
                                                    minute: '2-digit'
                                                })}
                                            </td>
                                            <td className="py-4">
                                                <div className="font-bold text-main">{req.pilgrim_name}</div>
                                                <div className="text-[10px] text-dim font-mono">{req.pilgrim_phone}</div>
                                                <div className="text-[9px] text-emerald-500 font-semibold">{req.group_name}</div>
                                            </td>
                                            <td className="py-4">
                                                <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                                    req.category === 'SANTE' ? 'bg-red-500/10 text-red-500 border border-red-500/20' :
                                                    req.category === 'GROUPE_PERDU' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                                    req.category === 'BAGAGES' ? 'bg-blue-500/10 text-blue-500 border border-blue-500/20' :
                                                    req.category === 'LOGEMENT' ? 'bg-purple-500/10 text-purple-500 border border-purple-500/20' :
                                                    'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                                }`}>
                                                    {req.category === 'SANTE' ? 'Santé' :
                                                     req.category === 'GROUPE_PERDU' ? 'Groupe Perdu' :
                                                     req.category === 'BAGAGES' ? 'Bagages' :
                                                     req.category === 'LOGEMENT' ? 'Logement' :
                                                     req.category || 'Autre'}
                                                </span>
                                            </td>
                                            <td className="py-4">
                                                <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${
                                                    req.priority === 'CRITIQUE' ? 'bg-red-600 text-white animate-pulse' : 'bg-white/10 text-dim'
                                                }`}>
                                                    {req.priority}
                                                </span>
                                            </td>
                                            <td className="py-4 max-w-xs font-light text-main whitespace-pre-line leading-relaxed italic">
                                                "{req.message}"
                                            </td>
                                            <td className="py-4 text-right">
                                                {req.status === 'OPEN' && (
                                                    <button
                                                        onClick={() => handleResolveAssistance(req.id)}
                                                        className="px-3.5 py-2 bg-emerald-500/10 hover:bg-emerald-500 hover:text-[#050605] border border-emerald-500/20 text-emerald-500 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all"
                                                    >
                                                        Résoudre
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* Modal: Approve Registration Request */}
            {showApproveModal && selectedRequest && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                    <form onSubmit={handleApproveSubmit} className="glass w-full max-w-md p-8 rounded-[2.5rem] border-emerald-500/10 space-y-6">
                        <div>
                            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-500 font-black">MODÉRATION D'ACCÈS</span>
                            <h3 className="text-xl font-black uppercase tracking-tighter text-main mt-1">Approuver l'inscription</h3>
                            <p className="text-xs text-dim mt-2">
                                Vous allez valider le dossier de <strong className="text-main uppercase">{selectedRequest.family_name} {selectedRequest.first_name}</strong> ({selectedRequest.email}).
                            </p>
                        </div>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Associer à un Groupe de Voyage (Optionnel)</label>
                                <select 
                                    value={approveForm.groupId}
                                    onChange={(e) => setApproveForm({ ...approveForm, groupId: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="" className="bg-[#0b0e0c] text-main">Sans groupe (à assigner plus tard)</option>
                                    {groups.map(g => (
                                        <option key={g.id} value={g.id} className="bg-[#0b0e0c] text-main">{g.name}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <button 
                                type="button"
                                onClick={() => { setShowApproveModal(false); setSelectedRequest(null); }}
                                className="w-1/2 btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-500/10 text-main"
                            >
                                Annuler
                            </button>
                            <button 
                                type="submit"
                                className="w-1/2 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-[#050605] rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all shadow-lg shadow-emerald-500/20"
                            >
                                Valider & Créer
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal: Add Pilgrim */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                    <form onSubmit={handleAddPilgrimSubmit} className="glass w-full max-w-md p-8 rounded-[2.5rem] border-emerald-500/10 space-y-6">
                        <h3 className="text-xl font-black uppercase tracking-tighter text-main m-0">Nouveau Dossier Pèlerin</h3>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Prénom</label>
                                <input 
                                    type="text" 
                                    required
                                    value={addForm.firstName}
                                    onChange={(e) => setAddForm({ ...addForm, firstName: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Nom de Famille</label>
                                <input 
                                    type="text" 
                                    required
                                    value={addForm.familyName}
                                    onChange={(e) => setAddForm({ ...addForm, familyName: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Adresse Email (Optionnel)</label>
                                <input 
                                    type="email" 
                                    value={addForm.email}
                                    onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Genre</label>
                                <select 
                                    value={addForm.gender}
                                    onChange={(e) => setAddForm({ ...addForm, gender: e.target.value as 'M' | 'F' })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="M" className="bg-[#0b0e0c] text-main">Masculin</option>
                                    <option value="F" className="bg-[#0b0e0c] text-main">Féminin</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Groupe de Voyage (Optionnel)</label>
                                <select 
                                    value={addForm.groupId}
                                    onChange={(e) => setAddForm({ ...addForm, groupId: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="" className="bg-[#0b0e0c] text-main">Aucun groupe (à assigner plus tard)</option>
                                    {groups.map(g => (
                                        <option key={g.id} value={g.id} className="bg-[#0b0e0c] text-main">{g.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Vol Assigné (Optionnel)</label>
                                <select 
                                    value={addForm.flightId || ''}
                                    onChange={(e) => setAddForm({ ...addForm, flightId: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="" className="bg-[#0b0e0c] text-main">Aucun vol assigné</option>
                                    {availableFlights.map(f => {
                                        const segments = f.flight_segments || [];
                                        const firstSeg = segments[0];
                                        const lastSeg = segments[segments.length - 1];
                                        const dateStr = firstSeg ? new Date(firstSeg.departure_time).toLocaleDateString('fr-FR') : '';
                                        const display = firstSeg
                                            ? `${firstSeg.airline || ''} (${firstSeg.flight_number || ''}) - ${firstSeg.departure_airport || ''} ➔ ${lastSeg?.arrival_airport || firstSeg.arrival_airport || ''} (${dateStr})`
                                            : `Vol #${f.id.slice(0, 8)}`;
                                        return (
                                            <option key={f.id} value={f.id} className="bg-[#0b0e0c] text-main">
                                                {display}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Type de Chambre Souhaité</label>
                                <select 
                                    value={addForm.requestedRoomType}
                                    onChange={(e) => setAddForm({ ...addForm, requestedRoomType: e.target.value as 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'QUADRUPLE' | 'QUINTUPLE' })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="SINGLE" className="bg-[#0b0e0c] text-main">Single (1 personne)</option>
                                    <option value="DOUBLE" className="bg-[#0b0e0c] text-main">Double (2 personnes)</option>
                                    <option value="TRIPLE" className="bg-[#0b0e0c] text-main">Triple (3 personnes)</option>
                                    <option value="QUADRUPLE" className="bg-[#0b0e0c] text-main">Quadruple (4 personnes)</option>
                                    <option value="QUINTUPLE" className="bg-[#0b0e0c] text-main">Quintuple (5 personnes)</option>
                                </select>
                            </div>
                            <div className="flex items-center gap-3 pt-2">
                                <input 
                                    type="checkbox" 
                                    id="addHasBreakfast"
                                    checked={addForm.hasBreakfast}
                                    onChange={(e) => setAddForm({ ...addForm, hasBreakfast: e.target.checked })}
                                    className="w-4 h-4 rounded border-emerald-500/10 text-emerald-500 focus:ring-emerald-500 bg-[#0b0e0c] outline-none"
                                />
                                <label htmlFor="addHasBreakfast" className="text-xs text-main font-bold cursor-pointer select-none">
                                    Inclure l'option Petit Déjeuner
                                </label>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <button 
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                className="w-1/2 btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-500/10 text-main"
                            >
                                Annuler
                            </button>
                            <button 
                                type="submit"
                                className="w-1/2 px-6 py-3 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#050605] rounded-2xl font-black uppercase tracking-widest text-[10px]"
                            >
                                Enregistrer
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal: Edit Pilgrim */}
            {showEditModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                    <form onSubmit={handleEditPilgrimSubmit} className="glass w-full max-w-md p-8 rounded-[2.5rem] border-emerald-500/10 space-y-6">
                        <h3 className="text-xl font-black uppercase tracking-tighter text-main m-0">Modifier le Dossier Pèlerin</h3>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Prénom</label>
                                <input 
                                    type="text" 
                                    required
                                    value={editForm.firstName}
                                    onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Nom de Famille</label>
                                <input 
                                    type="text" 
                                    required
                                    value={editForm.familyName}
                                    onChange={(e) => setEditForm({ ...editForm, familyName: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Adresse Email (Optionnel)</label>
                                <input 
                                    type="email" 
                                    value={editForm.email}
                                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">N° de Facture</label>
                                <input 
                                    type="text" 
                                    placeholder="Ex: FAC-2026-001"
                                    value={editForm.invoiceNumber}
                                    onChange={(e) => setEditForm({ ...editForm, invoiceNumber: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main font-mono uppercase"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Téléphone</label>
                                <input 
                                    type="tel" 
                                    placeholder="Ex: 06 12 34 56 78"
                                    value={editForm.phone}
                                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Adresse Postale</label>
                                <input 
                                    type="text" 
                                    placeholder="Rue, bâtiment..."
                                    value={editForm.address}
                                    onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Code Postal</label>
                                    <input 
                                        type="text" 
                                        placeholder="Ex: 75001"
                                        value={editForm.postalCode}
                                        onChange={(e) => setEditForm({ ...editForm, postalCode: e.target.value })}
                                        className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Ville</label>
                                    <input 
                                        type="text" 
                                        placeholder="Ex: Paris"
                                        value={editForm.city}
                                        onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                                        className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Genre</label>
                                <select 
                                    value={editForm.gender}
                                    onChange={(e) => setEditForm({ ...editForm, gender: e.target.value as 'M' | 'F' })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="M" className="bg-[#0b0e0c] text-main">Masculin</option>
                                    <option value="F" className="bg-[#0b0e0c] text-main">Féminin</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Groupe de Voyage (Optionnel)</label>
                                <select 
                                    value={editForm.groupId}
                                    onChange={(e) => setEditForm({ ...editForm, groupId: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="" className="bg-[#0b0e0c] text-main">Aucun groupe (retirer du groupe)</option>
                                    {groups.map(g => (
                                        <option key={g.id} value={g.id} className="bg-[#0b0e0c] text-main">{g.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Vol Assigné (Optionnel)</label>
                                <select 
                                    value={editForm.flightId || ''}
                                    onChange={(e) => setEditForm({ ...editForm, flightId: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="" className="bg-[#0b0e0c] text-main">Aucun vol assigné</option>
                                    {availableFlights.map(f => {
                                        const segments = f.flight_segments || [];
                                        const firstSeg = segments[0];
                                        const lastSeg = segments[segments.length - 1];
                                        const dateStr = firstSeg ? new Date(firstSeg.departure_time).toLocaleDateString('fr-FR') : '';
                                        const display = firstSeg
                                            ? `${firstSeg.airline || ''} (${firstSeg.flight_number || ''}) - ${firstSeg.departure_airport || ''} ➔ ${lastSeg?.arrival_airport || firstSeg.arrival_airport || ''} (${dateStr})`
                                            : `Vol #${f.id.slice(0, 8)}`;
                                        return (
                                            <option key={f.id} value={f.id} className="bg-[#0b0e0c] text-main">
                                                {display}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Type de Chambre Souhaité</label>
                                <select 
                                    value={editForm.requestedRoomType}
                                    onChange={(e) => setEditForm({ ...editForm, requestedRoomType: e.target.value as 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'QUADRUPLE' | 'QUINTUPLE' })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="SINGLE" className="bg-[#0b0e0c] text-main">Single (1 personne)</option>
                                    <option value="DOUBLE" className="bg-[#0b0e0c] text-main">Double (2 personnes)</option>
                                    <option value="TRIPLE" className="bg-[#0b0e0c] text-main">Triple (3 personnes)</option>
                                    <option value="QUADRUPLE" className="bg-[#0b0e0c] text-main">Quadruple (4 personnes)</option>
                                    <option value="QUINTUPLE" className="bg-[#0b0e0c] text-main">Quintuple (5 personnes)</option>
                                </select>
                            </div>
                            <div className="flex items-center gap-3 pt-2">
                                <input 
                                    type="checkbox" 
                                    id="editHasBreakfast"
                                    checked={editForm.hasBreakfast}
                                    onChange={(e) => setEditForm({ ...editForm, hasBreakfast: e.target.checked })}
                                    className="w-4 h-4 rounded border-emerald-500/10 text-emerald-500 focus:ring-emerald-500 bg-[#0b0e0c] outline-none"
                                />
                                <label htmlFor="editHasBreakfast" className="text-xs text-main font-bold cursor-pointer select-none">
                                    Option Petit Déjeuner souscrite
                                </label>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <button 
                                type="button"
                                onClick={() => setShowEditModal(false)}
                                className="w-1/2 btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-500/10 text-main"
                            >
                                Annuler
                            </button>
                            <button 
                                type="submit"
                                className="w-1/2 px-6 py-3 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#050605] rounded-2xl font-black uppercase tracking-widest text-[10px]"
                            >
                                Modifier
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal: Encaisser règlement */}
            {showPaymentModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                    <form onSubmit={handlePaymentSubmit} className="glass w-full max-w-md p-8 rounded-[2.5rem] border-emerald-500/10 space-y-6">
                        <h3 className="text-xl font-black uppercase tracking-tighter text-main m-0">Saisie de Règlement</h3>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Montant (€)</label>
                                <input 
                                    type="number" 
                                    required
                                    placeholder="Ex: 500"
                                    value={paymentForm.amount}
                                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Moyen de Paiement</label>
                                <select 
                                    value={paymentForm.method}
                                    onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value as any })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="TRANSFER" className="bg-[#0b0e0c] text-main">Virement Bancaire</option>
                                    <option value="CARD" className="bg-[#0b0e0c] text-main">Carte Bancaire</option>
                                    <option value="CASH" className="bg-[#0b0e0c] text-main">Espèces</option>
                                    <option value="CHECK" className="bg-[#0b0e0c] text-main">Chèque</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Référence / Numéro</label>
                                <input 
                                    type="text" 
                                    placeholder="Ex: VIR-98212"
                                    value={paymentForm.reference}
                                    onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <button 
                                type="button"
                                onClick={() => setShowPaymentModal(false)}
                                className="w-1/2 btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-500/10 text-main"
                            >
                                Annuler
                            </button>
                            <button 
                                type="submit"
                                className="w-1/2 px-6 py-3 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#050605] rounded-2xl font-black uppercase tracking-widest text-[10px]"
                            >
                                Confirmer Encaissement
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal: Modifier règlement */}
            {showEditPaymentModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                    <form onSubmit={handleEditPaymentSubmit} className="glass w-full max-w-md p-8 rounded-[2.5rem] border-emerald-500/10 space-y-6">
                        <h3 className="text-xl font-black uppercase tracking-tighter text-main m-0">Modifier le Règlement</h3>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Montant (€)</label>
                                <input 
                                    type="number" 
                                    required
                                    placeholder="Ex: 500"
                                    value={editPaymentForm.amount}
                                    onChange={(e) => setEditPaymentForm({ ...editPaymentForm, amount: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Moyen de Paiement</label>
                                <select 
                                    value={editPaymentForm.method}
                                    onChange={(e) => setEditPaymentForm({ ...editPaymentForm, method: e.target.value as any })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="TRANSFER" className="bg-[#0b0e0c] text-main">Virement Bancaire</option>
                                    <option value="CARD" className="bg-[#0b0e0c] text-main">Carte Bancaire</option>
                                    <option value="CASH" className="bg-[#0b0e0c] text-main">Espèces</option>
                                    <option value="CHECK" className="bg-[#0b0e0c] text-main">Chèque</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Référence / Numéro</label>
                                <input 
                                    type="text" 
                                    placeholder="Ex: VIR-98212"
                                    value={editPaymentForm.reference}
                                    onChange={(e) => setEditPaymentForm({ ...editPaymentForm, reference: e.target.value })}
                                    className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                />
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <button 
                                type="button"
                                onClick={() => {
                                    setShowEditPaymentModal(false);
                                    setEditingPayment(null);
                                }}
                                className="w-1/2 btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-500/10 text-main"
                            >
                                Annuler
                            </button>
                            <button 
                                type="submit"
                                className="w-1/2 px-6 py-3 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#050605] rounded-2xl font-black uppercase tracking-widest text-[10px]"
                            >
                                Confirmer Modification
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal: Gérer le Visa */}
            {showVisaModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                    <form onSubmit={handleVisaSubmit} className="glass w-full max-w-md p-8 rounded-[2.5rem] border-emerald-500/10 space-y-6">
                        <h3 className="text-xl font-black uppercase tracking-tighter text-main m-0">Mise à jour du Visa</h3>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Statut du Visa</label>
                                <select 
                                    value={visaForm.status}
                                    onChange={(e) => setVisaForm({ ...visaForm, status: e.target.value as any })}
                                    className="w-full glass px-4 py-3 rounded-2xl border border-emerald-500/5 outline-none text-sm text-main"
                                >
                                    <option value="PENDING" className="bg-[#0b0e0c] text-main">En attente / En cours</option>
                                    <option value="APPROVED" className="bg-[#0b0e0c] text-main">Approuvé</option>
                                    <option value="REJECTED" className="bg-[#0b0e0c] text-main">Rejeté</option>
                                </select>
                            </div>
                            
                            {visaForm.status === 'APPROVED' && (
                                <div>
                                    <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-1">Document du Visa (PDF ou Image)</label>
                                    <input 
                                        type="file" 
                                        accept=".pdf,image/*"
                                        required={!visaForm.visaUrl}
                                        onChange={(e) => {
                                            if (e.target.files && e.target.files[0]) {
                                                setSelectedVisaFile(e.target.files[0]);
                                            }
                                        }}
                                        className="w-full glass px-4 py-3 rounded-2xl border-emerald-500/5 outline-none text-sm text-main"
                                    />
                                    {visaForm.visaUrl && (
                                        <p className="text-xs text-dim mt-2 truncate">
                                            Document existant : {visaForm.visaUrl.split('/').pop()}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="flex gap-4">
                            <button 
                                type="button"
                                onClick={() => setShowVisaModal(false)}
                                className="w-1/2 btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-500/10 text-main"
                            >
                                Annuler
                            </button>
                            <button 
                                type="submit"
                                className="w-1/2 px-6 py-3 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#050605] rounded-2xl font-black uppercase tracking-widest text-[10px]"
                            >
                                Valider Statut
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Modal: Confirmer la Suppression (Double confirmation) */}
            {showDeleteModal && selectedPilgrim && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
                    <div className="glass w-full max-w-md p-8 rounded-[2.5rem] border-red-500/10 space-y-6">
                        <div className="flex items-center gap-3 text-red-500">
                            <ShieldAlert className="w-6 h-6" />
                            <h3 className="text-xl font-black uppercase tracking-tighter text-main m-0">Suppression Critique</h3>
                        </div>

                        <div className="space-y-4">
                            <p className="text-xs text-sub leading-relaxed font-light">
                                Vous êtes sur le point de supprimer définitivement le pèlerin <strong className="text-white uppercase font-black">{selectedPilgrim.first_name} {selectedPilgrim.family_name}</strong>.
                            </p>
                            <p className="text-xs text-red-500 font-bold uppercase tracking-wider bg-red-500/10 p-4 rounded-2xl border border-red-500/20">
                                Attention : Cette action supprimera sa fiche, son profil et son compte d'accès Supabase Auth. Cette opération est irréversible.
                            </p>
                            <div>
                                <label className="block text-[9px] font-black uppercase tracking-wider text-dim mb-2">
                                    Veuillez écrire <strong className="text-white">SUPPRIMER</strong> pour confirmer :
                                </label>
                                <input 
                                    type="text" 
                                    placeholder="SUPPRIMER"
                                    value={deleteConfirmText}
                                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                                    className="w-full glass px-4 py-3 rounded-2xl border-red-500/20 outline-none text-sm text-main font-bold uppercase tracking-widest text-center"
                                />
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <button 
                                type="button"
                                onClick={() => {
                                    setShowDeleteModal(false);
                                    setDeleteConfirmText('');
                                }}
                                className="w-1/2 btn-secondary py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-500/10 text-main"
                            >
                                Annuler
                            </button>
                            <button 
                                type="button"
                                disabled={deleteConfirmText !== 'SUPPRIMER'}
                                onClick={handleDeletePilgrim}
                                className="w-1/2 px-6 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-20 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all"
                            >
                                Confirmer
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Refuser un paiement avec motif obligatoire */}
            {showRejectPaymentModal && rejectingPayment && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-[#0b0e0c] border border-red-500/20 rounded-[2rem] max-w-md w-full p-6 md:p-8 space-y-4 shadow-2xl relative">
                        <div className="space-y-1">
                            <span className="text-[10px] font-black uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                                <XCircle className="w-4 h-4 text-red-500" /> Refus de Déclaration de Paiement
                            </span>
                            <h3 className="text-lg font-black text-main uppercase">
                                Non-validation du règlement
                            </h3>
                            <p className="text-dim text-xs leading-relaxed">
                                Déclaration de <strong className="text-white">{Number(rejectingPayment.amount).toLocaleString('fr-FR')} €</strong> par <strong className="text-white uppercase">{rejectingPayment.pilgrim_name}</strong>.
                                Le pèlerin recevra immédiatement une notification avec votre motif pour régulariser sa situation.
                            </p>
                        </div>

                        <div>
                            <label className="block text-[10px] font-black uppercase tracking-wider text-dim mb-1.5">
                                Motif du refus (obligatoire) *
                            </label>
                            <textarea
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                                rows={3}
                                placeholder="Ex: Virement non crédité sur le compte bancaire de l'agence à ce jour, ou justificatif illisible."
                                className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-xs text-main focus:border-red-500 outline-none transition-all resize-none"
                            />
                        </div>

                        <div className="flex justify-end gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setShowRejectPaymentModal(false);
                                    setRejectingPayment(null);
                                    setRejectionReason('');
                                }}
                                disabled={paymentActionLoading === rejectingPayment.id}
                                className="px-4 py-2.5 bg-white/5 hover:bg-white/10 text-dim text-xs font-bold rounded-xl transition-all"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmRejectPayment}
                                disabled={paymentActionLoading === rejectingPayment.id || !rejectionReason.trim()}
                                className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all disabled:opacity-40 flex items-center gap-1.5 cursor-pointer shadow-lg shadow-red-600/20"
                            >
                                {paymentActionLoading === rejectingPayment.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>Confirmer le refus</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
