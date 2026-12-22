'use server';

import { createClient, createAdminClient } from '@/utils/supabase/server';
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { isAdminAuthenticated } from './auth';
import { resolvePilgrimIdByEmail } from './logistics';
import zlib from 'zlib';
import crypto from 'crypto';
import { encryptToken, decryptToken, hashPIN } from '../utils/crypto';
import { purgePilgrimStorageFiles } from '../utils/storagePurge';
import { validateUploadedFile } from '@/types/documents';
import {
    NusukInquirySchema,
    type NusukInquiryInput,
    buildNusukBackofficeMessage,
    buildNusukWhatsAppUrl,
} from '@/lib/data/nusukOffers';
import { BRAND_EMAIL, BRAND_NAME, BRAND_SITE_URL } from '@/lib/config/brand';
import { verifyPilgrimCookie } from '@/lib/utils/authProtection';

export async function getPilgrimsList(filters?: { groupId?: string; visaStatus?: string }) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) throw new Error("Non autorisé");

    const supabase = createAdminClient();
    let query = supabase
        .from('profiles')
        .select(`
            *,
            pilgrims!pilgrims_id_fkey!inner(
                id,
                group_id,
                individual_flight_info,
                individual_hotel_info,
                land_transfers,
                package_price,
                family_head_id,
                requested_room_type,
                has_breakfast,
                groups(name, status)
            )
        `)
        .eq('role', 'PILGRIM');

    if (filters?.groupId) {
        if (filters.groupId === 'UNASSIGNED' || filters.groupId === 'NONE' || filters.groupId === 'no-group') {
            query = query.is('pilgrims.group_id', null);
        } else {
            query = query.eq('pilgrims.group_id', filters.groupId);
        }
    }
    if (filters?.visaStatus) {
        query = query.eq('visa_status', filters.visaStatus);
    }

    const { data, error } = await query;
    if (error) {
        console.error("Error fetching pilgrims:", error);
        return [];
    }

    const signedList = await Promise.all(data.map(async (p: any) => {
        const pilgrimDetail = Array.isArray(p.pilgrims) ? p.pilgrims[0] : p.pilgrims;
        let visaUrl = p.visa_url || '';

        if (visaUrl && !visaUrl.startsWith('http')) {
            try {
                const { data: signedData } = await supabase.storage
                    .from('pelerin-documents')
                    .createSignedUrl(visaUrl, 3600);
                if (signedData) {
                    visaUrl = signedData.signedUrl;
                }
            } catch (err) {
                console.error("Error signing visa URL:", err);
            }
        }

        return {
            id: p.id,
            first_name: p.full_name?.split(' ')[0] || '',
            family_name: p.family_name || p.full_name?.split(' ')[1] || '',
            gender: p.gender,
            email: p.email || '',
            visa_status: p.visa_status || 'PENDING',
            visa_url: visaUrl,
            checkin_done: !!p.checkin_done,
            group_name: pilgrimDetail?.groups?.name || 'Sans Groupe',
            group_status: pilgrimDetail?.groups?.status || null,
            group_id: pilgrimDetail?.group_id || null,
            individual_flight_info: pilgrimDetail?.individual_flight_info || null,
            individual_hotel_info: pilgrimDetail?.individual_hotel_info || null,
            land_transfers: pilgrimDetail?.land_transfers || null,
            package_price: pilgrimDetail?.package_price !== null && pilgrimDetail?.package_price !== undefined ? Number(pilgrimDetail.package_price) : 2500,
            family_head_id: pilgrimDetail?.family_head_id || null,
            requested_room_type: pilgrimDetail?.requested_room_type || 'DOUBLE',
            has_breakfast: !!pilgrimDetail?.has_breakfast,
            phone: p.phone || '',
            address: p.address || '',
            postal_code: p.postal_code || '',
            city: p.city || '',
            invoice_number: p.invoice_number || ''
        };
    }));

    return signedList;
}

export async function createPilgrim(data: {
    email?: string;
    firstName: string;
    familyName: string;
    gender: 'M' | 'F';
    groupId?: string;
    flightId?: string;
    requestedRoomType?: 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'QUADRUPLE' | 'QUINTUPLE';
    hasBreakfast?: boolean;
}) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    const supabaseAdmin = createAdminClient();
    try {
        let realUserId: string = crypto.randomUUID();

        const normalizedEmail = data.email ? data.email.trim().toLowerCase() : null;

        // 1. Si un email est renseigné, créer un vrai utilisateur dans Supabase Auth
        if (normalizedEmail) {
            const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
                email: normalizedEmail,
                email_confirm: true
            });

            if (authError) {
                // En cas d'email déjà pris, on essaie de retrouver l'utilisateur existant
                if (authError.message.includes("already registered") || authError.status === 422) {
                    const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers();
                    if (!listError && listData?.users) {
                        const matchedUser = listData.users.find(u => u.email === normalizedEmail);
                        if (matchedUser) {
                            realUserId = matchedUser.id;
                        } else {
                            throw authError;
                        }
                    } else {
                        throw authError;
                    }
                } else {
                    throw authError;
                }
            } else if (authUser?.user) {
                realUserId = authUser.user.id;
            }
        }

        // 2. Insère le profil avec le vrai UUID
        const { error: profileError } = await supabase
            .from('profiles')
            .insert({
                id: realUserId,
                full_name: `${data.firstName} ${data.familyName}`,
                family_name: data.familyName,
                gender: data.gender,
                role: 'PILGRIM',
                visa_status: 'PENDING',
                checkin_done: false,
                email: normalizedEmail
            });

        if (profileError) throw profileError;

        let individualFlightInfo = null;
        if (data.flightId) {
            const { data: flight } = await supabase
                .from('flights')
                .select('*, flight_segments(*)')
                .eq('id', data.flightId)
                .single();
            if (flight && flight.flight_segments) {
                const sortedSegments = [...flight.flight_segments].sort((a, b) => a.sequence_order - b.sequence_order);
                individualFlightInfo = {
                    selected_flight_id: data.flightId,
                    flights: sortedSegments.map(s => ({
                        flight_number: s.flight_number,
                        airline: s.airline,
                        departure_airport: s.departure_airport,
                        arrival_airport: s.arrival_airport,
                        departure_time: s.departure_time,
                        arrival_time: s.arrival_time
                    })),
                    baggage_policy: "2 x 23kg inclus"
                };
            }
        }

        // 2. Insère dans la table pilgrims
        const { error: pilgrimError } = await supabase
            .from('pilgrims')
            .insert({
                id: realUserId,
                group_id: data.groupId || null,
                individual_flight_info: individualFlightInfo,
                requested_room_type: data.requestedRoomType || 'DOUBLE',
                has_breakfast: data.hasBreakfast || false
            });

        if (pilgrimError) throw pilgrimError;

        revalidatePath('/backoffice/concierge');
        return { success: true, id: realUserId };
    } catch (e: any) {
        console.error("Error creating pilgrim:", e);
        return { error: e.message || "Erreur lors de la création du pèlerin" };
    }
}

export async function updatePilgrimAction(id: string, data: {
    email?: string;
    firstName: string;
    familyName: string;
    gender: 'M' | 'F';
    groupId?: string;
    flightId?: string;
    requestedRoomType?: 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'QUADRUPLE' | 'QUINTUPLE';
    hasBreakfast?: boolean;
    phone?: string;
    address?: string;
    postalCode?: string;
    city?: string;
    invoiceNumber?: string;
}) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const normalizedEmail = data.email ? data.email.trim().toLowerCase() : null;

        // 1. Mettre à jour profiles
        const profileUpdate: any = {
            full_name: `${data.firstName} ${data.familyName}`,
            family_name: data.familyName,
            gender: data.gender,
            email: normalizedEmail
        };
        if (data.phone !== undefined) profileUpdate.phone = data.phone;
        if (data.address !== undefined) profileUpdate.address = data.address;
        if (data.postalCode !== undefined) profileUpdate.postal_code = data.postalCode;
        if (data.city !== undefined) profileUpdate.city = data.city;
        if (data.invoiceNumber !== undefined) profileUpdate.invoice_number = data.invoiceNumber;

        const { error: profileError } = await supabase
            .from('profiles')
            .update(profileUpdate)
            .eq('id', id);

        if (profileError) throw profileError;

        let individualFlightInfo = undefined;
        if (data.flightId !== undefined) {
            if (data.flightId) {
                const { data: flight } = await supabase
                    .from('flights')
                    .select('*, flight_segments(*)')
                    .eq('id', data.flightId)
                    .single();
                if (flight && flight.flight_segments) {
                    const sortedSegments = [...flight.flight_segments].sort((a, b) => a.sequence_order - b.sequence_order);
                    individualFlightInfo = {
                        selected_flight_id: data.flightId,
                        flights: sortedSegments.map(s => ({
                            flight_number: s.flight_number,
                            airline: s.airline,
                            departure_airport: s.departure_airport,
                            arrival_airport: s.arrival_airport,
                            departure_time: s.departure_time,
                            arrival_time: s.arrival_time
                        })),
                        baggage_policy: "2 x 23kg inclus"
                    };
                }
            } else {
                individualFlightInfo = null;
            }
        }

        const updateData: any = {
            group_id: data.groupId || null
        };
        if (individualFlightInfo !== undefined) {
            updateData.individual_flight_info = individualFlightInfo;
        }
        if (data.requestedRoomType !== undefined) {
            updateData.requested_room_type = data.requestedRoomType;
        }
        if (data.hasBreakfast !== undefined) {
            updateData.has_breakfast = data.hasBreakfast;
        }

        // 2. Mettre à jour pilgrims
        const { error: pilgrimError } = await supabase
            .from('pilgrims')
            .update(updateData)
            .eq('id', id);

        if (pilgrimError) throw pilgrimError;

        revalidatePath('/backoffice/concierge');
        return { success: true };
    } catch (e: any) {
        console.error("Error updating pilgrim:", e);
        return { error: e.message || "Erreur lors de la mise à jour du pèlerin" };
    }
}

export async function updateVisaStatus(
    pilgrimId: string,
    status: 'PENDING' | 'APPROVED' | 'REJECTED',
    visaUrl?: string
) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('profiles')
            .update({
                visa_status: status,
                visa_url: visaUrl || null
            })
            .eq('id', pilgrimId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error updating visa status:", e);
        return { error: e.message || "Erreur lors de la mise à jour du visa" };
    }
}

export async function addPayment(
    pilgrimId: string,
    amount: number,
    method: 'CASH' | 'TRANSFER' | 'CARD' | 'CHECK',
    reference?: string
) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        // Résolution de l'ID administrateur
        const { data: adminProfile } = await supabase
            .from('profiles')
            .select('id')
            .eq('role', 'SUPER_ADMIN')
            .limit(1)
            .single();

        const agencyId = adminProfile?.id || crypto.randomUUID();

        const { error } = await supabase
            .from('payments')
            .insert({
                agency_id: agencyId,
                pilgrim_id: pilgrimId,
                amount: amount,
                method: method,
                status: 'COMPLETED',
                reference: reference || null
            });

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error adding payment:", e);
        return { error: e.message || "Erreur lors de l'enregistrement du règlement" };
    }
}

export async function updatePayment(
    paymentId: string,
    amount: number,
    method: 'CASH' | 'TRANSFER' | 'CARD' | 'CHECK',
    reference?: string
) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('payments')
            .update({
                amount: amount,
                method: method,
                reference: reference || null
            })
            .eq('id', paymentId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error updating payment:", e);
        return { error: e.message || "Erreur lors de la modification du règlement" };
    }
}

export async function deletePayment(paymentId: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('payments')
            .delete()
            .eq('id', paymentId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error deleting payment:", e);
        return { error: e.message || "Erreur lors de la suppression du règlement" };
    }
}

export async function getPilgrimPayments(pilgrimId: string) {
    const supabase = createAdminClient();
    const { data, error } = await supabase
        .from('payments')
        .select('*')
        .eq('pilgrim_id', pilgrimId)
        .order('created_at', { ascending: false });

    if (error) {
        console.error("Error fetching pilgrim payments:", error);
        return [];
    }
    return data;
}

/**
 * Déclaration de paiement par le pèlerin avec justificatif (PDF, JPEG, PNG, WebP <= 5Mo)
 */
export async function submitPilgrimPaymentProofAction(formData: FormData) {
    const supabase = createAdminClient();
    try {
        const amountStr = formData.get('amount') as string;
        const method = (formData.get('method') as string || 'TRANSFER') as 'CASH' | 'TRANSFER' | 'CARD' | 'CHECK';
        const reference = (formData.get('reference') as string || '').trim();
        const file = formData.get('file') as File | null;
        const requestedPilgrimId = (formData.get('pilgrimId') as string || '').trim();

        const amount = parseFloat(amountStr);
        if (isNaN(amount) || amount <= 0) {
            return { error: "Veuillez saisir un montant valide supérieur à 0 €." };
        }

        if (!file || !(file instanceof File) || file.size === 0) {
            return { error: "Veuillez joindre une preuve de paiement (reçu de virement ou justificatif bancaire)." };
        }

        // Contrôle du format et de la taille (5 Mo max)
        const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
        if (!allowedTypes.includes(file.type)) {
            return { error: "Format de fichier non supporté. Formats acceptés : PDF, JPEG, PNG, WebP." };
        }
        if (file.size > 5 * 1024 * 1024) {
            return { error: "Le justificatif est trop volumineux (5 Mo maximum)." };
        }

        // Authentification et contrôle anti-IDOR
        const authClient = createClient();
        const { data: { user } } = await authClient.auth.getUser();
        const pilgrimCookieId = verifyPilgrimCookie(cookies().get('pilgrim_id')?.value);
        const isAdmin = await isAdminAuthenticated();

        let resolvedId: string | null = null;
        if (pilgrimCookieId) {
            resolvedId = pilgrimCookieId;
        } else if (user) {
            resolvedId = await resolvePilgrimIdByEmail(user.id, user.email || undefined);
        }

        let targetPilgrimId = requestedPilgrimId || resolvedId;

        // Si targetPilgrimId est l'ID d'authentification ou vide, normaliser avec l'ID pèlerin réel
        if (user && (targetPilgrimId === user.id || !targetPilgrimId)) {
            targetPilgrimId = resolvedId;
        }

        if (!isAdmin) {
            if (!resolvedId) {
                return { error: "Non autorisé. Veuillez vous connecter." };
            }
            if (targetPilgrimId !== resolvedId) {
                // Vérifier si resolvedId et targetPilgrimId partagent le même dossier de famille
                const { data: pilgrimRecords } = await supabase
                    .from('pilgrims')
                    .select('id, family_head_id')
                    .in('id', [resolvedId, targetPilgrimId]);

                if (pilgrimRecords && pilgrimRecords.length === 2) {
                    const selfRecord = pilgrimRecords.find(p => p.id === resolvedId);
                    const targetRecord = pilgrimRecords.find(p => p.id === targetPilgrimId);
                    const selfHead = selfRecord?.family_head_id || resolvedId;
                    const targetHead = targetRecord?.family_head_id || targetPilgrimId;

                    if (selfHead !== targetHead) {
                        return { error: "Action non autorisée sur ce dossier pèlerin." };
                    }
                } else {
                    return { error: "Action non autorisée sur ce dossier pèlerin." };
                }
            }
        }

        if (!targetPilgrimId) {
            return { error: "Dossier pèlerin introuvable." };
        }

        // 0. Validation de sécurité hermétique (Anti-XSS SVG/HTML, extensions & MIME hermétiques)
        const fileCheck = validateUploadedFile(file, 10 * 1024 * 1024);
        if (!fileCheck.valid) {
            return { error: fileCheck.error };
        }

        // Upload dans le bucket privé 'pelerin-documents'
        const cleanExt = fileCheck.cleanExt || 'pdf';
        const safeFileName = `${Date.now()}_proof.${cleanExt}`;
        const filePath = `payment-proofs/${targetPilgrimId}/${safeFileName}`;
        const fileBuffer = typeof file.arrayBuffer === 'function'
            ? Buffer.from(await file.arrayBuffer())
            : Buffer.from(await (file as any).text());

        const { error: uploadError } = await supabase.storage
            .from('pelerin-documents')
            .upload(filePath, fileBuffer, {
                contentType: fileCheck.resolvedMime,
                duplex: 'half'
            });

        if (uploadError) {
            console.error("Storage upload error:", uploadError);
            throw new Error("Impossible d'enregistrer le justificatif de paiement dans le stockage sécurisé.");
        }

        // Récupération de l'ID agence (toujours un profil admin valide, jamais un pèlerin)
        const { data: adminProfile } = await supabase
            .from('profiles')
            .select('id')
            .in('role', ['SUPER_ADMIN', 'ADMIN', 'AGENCY'])
            .limit(1)
            .maybeSingle();

        const agencyId = adminProfile?.id || null;

        // Insertion du règlement en attente (PENDING)
        const { data: paymentRecord, error: insertError } = await supabase
            .from('payments')
            .insert({
                agency_id: agencyId,
                pilgrim_id: targetPilgrimId,
                amount: amount,
                currency: 'EUR',
                method: method,
                status: 'PENDING',
                reference: reference || null,
                proof_path: filePath
            })
            .select('id')
            .single();

        if (insertError) {
            console.error("Payment insert error:", insertError);
            throw insertError;
        }

        // Notification conciergerie / agence
        try {
            const { data: profile } = await supabase
                .from('profiles')
                .select('full_name')
                .eq('id', targetPilgrimId)
                .maybeSingle();

            const pilgrimName = profile?.full_name || 'Un pèlerin';

            await supabase
                .from('notifications')
                .insert({
                    agency_id: agencyId,
                    pilgrim_id: targetPilgrimId,
                    type: 'INFO',
                    title: `Nouveau paiement déclaré : ${amount} €`,
                    content: `${pilgrimName} a déclaré un règlement de ${amount} € (${method}) avec justificatif. En attente de validation bancaire.`
                });
        } catch (notifErr) {
            console.error("Error creating payment notification:", notifErr);
        }

        revalidatePath('/dashboard');
        revalidatePath('/backoffice/concierge');
        return { success: true, paymentId: paymentRecord?.id };
    } catch (e: any) {
        console.error("Error submitting pilgrim payment:", e);
        return { error: e.message || "Erreur lors de la déclaration du paiement." };
    }
}

/**
 * Récupération de l'ensemble des paiements en attente de validation (Agence Backoffice)
 */
export async function getPendingPaymentsAction() {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé", data: [] };

    const supabase = createAdminClient();
    try {
        const { data: payments, error } = await supabase
            .from('payments')
            .select('*')
            .eq('status', 'PENDING')
            .order('created_at', { ascending: false });

        if (error) throw error;
        if (!payments || payments.length === 0) {
            return { success: true, data: [] };
        }

        const pilgrimIds = Array.from(new Set(payments.map(p => p.pilgrim_id)));
        const { data: profiles } = await supabase
            .from('profiles')
            .select('id, full_name, email, phone')
            .in('id', pilgrimIds);

        const { data: pilgrims } = await supabase
            .from('pilgrims')
            .select('id, group_id, groups(name)')
            .in('id', pilgrimIds);

        const profilesMap = new Map((profiles || []).map(p => [p.id, p]));
        const pilgrimsMap = new Map((pilgrims || []).map(p => [p.id, p]));

        const enriched = payments.map(p => {
            const prof = profilesMap.get(p.pilgrim_id);
            const pilg: any = pilgrimsMap.get(p.pilgrim_id);
            return {
                ...p,
                pilgrim_name: prof?.full_name || 'Pèlerin',
                pilgrim_email: prof?.email || '',
                pilgrim_phone: prof?.phone || '',
                group_name: pilg?.groups?.name || 'Sans Groupe'
            };
        });

        return { success: true, data: enriched };
    } catch (e: any) {
        console.error("Error fetching pending payments:", e);
        return { error: e.message || "Erreur lors de la récupération des paiements.", data: [] };
    }
}

/**
 * Validation de l'encaissement d'un paiement (Agence Backoffice)
 */
export async function approvePaymentAction(paymentId: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { data: adminProfile } = await supabase
            .from('profiles')
            .select('id')
            .eq('role', 'SUPER_ADMIN')
            .limit(1)
            .maybeSingle();

        const { data: payment, error: pFetchError } = await supabase
            .from('payments')
            .select('*')
            .eq('id', paymentId)
            .single();

        if (pFetchError || !payment) {
            return { error: "Paiement introuvable." };
        }

        const { error: updateError } = await supabase
            .from('payments')
            .update({
                status: 'COMPLETED',
                validated_at: new Date().toISOString(),
                validated_by: adminProfile?.id || null
            })
            .eq('id', paymentId);

        if (updateError) throw updateError;

        // Notification pèlerin
        try {
            await supabase
                .from('notifications')
                .insert({
                    agency_id: payment.agency_id || adminProfile?.id,
                    pilgrim_id: payment.pilgrim_id,
                    type: 'INFO',
                    title: 'Paiement encaissé et validé ✅',
                    content: `Votre règlement de ${payment.amount} € a bien été réceptionné sur notre compte bancaire et validé.`
                });
        } catch (notifErr) {
            console.error("Error creating approval notification:", notifErr);
        }

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error approving payment:", e);
        return { error: e.message || "Erreur lors de la validation du paiement." };
    }
}

/**
 * Refus d'un paiement déclaré avec motif obligatoire (Agence Backoffice)
 */
export async function rejectPaymentAction(paymentId: string, reason: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    if (!reason || !reason.trim()) {
        return { error: "Veuillez indiquer un motif de refus pour informer le pèlerin." };
    }

    const supabase = createAdminClient();
    try {
        const { data: adminProfile } = await supabase
            .from('profiles')
            .select('id')
            .eq('role', 'SUPER_ADMIN')
            .limit(1)
            .maybeSingle();

        const { data: payment, error: pFetchError } = await supabase
            .from('payments')
            .select('*')
            .eq('id', paymentId)
            .single();

        if (pFetchError || !payment) {
            return { error: "Paiement introuvable." };
        }

        const { error: updateError } = await supabase
            .from('payments')
            .update({
                status: 'FAILED',
                admin_notes: reason.trim(),
                validated_at: new Date().toISOString(),
                validated_by: adminProfile?.id || null
            })
            .eq('id', paymentId);

        if (updateError) throw updateError;

        // Notification pèlerin avec motif
        try {
            await supabase
                .from('notifications')
                .insert({
                    agency_id: payment.agency_id || adminProfile?.id,
                    pilgrim_id: payment.pilgrim_id,
                    type: 'INFO',
                    title: 'Paiement non validé ⚠️',
                    content: `Votre déclaration de paiement de ${payment.amount} € n'a pas pu être validée. Motif : ${reason.trim()}`
                });
        } catch (notifErr) {
            console.error("Error creating rejection notification:", notifErr);
        }

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error rejecting payment:", e);
        return { error: e.message || "Erreur lors du refus du paiement." };
    }
}

/**
 * Génération d'une URL signée temporaire (15 min) pour consulter la preuve de paiement
 */
export async function getPaymentProofSignedUrlAction(proofPath: string) {
    if (!proofPath) return { error: "Chemin de justificatif manquant." };

    const supabase = createAdminClient();
    const isAdmin = await isAdminAuthenticated();

    if (!isAdmin) {
        const authClient = createClient();
        const { data: { user } } = await authClient.auth.getUser();
        const pilgrimCookieId = verifyPilgrimCookie(cookies().get('pilgrim_id')?.value);
        const resolvedId = pilgrimCookieId || (user ? await resolvePilgrimIdByEmail(user.id, user.email || undefined) : null);

        if (!resolvedId) {
            return { error: "Non autorisé" };
        }

        if (!proofPath.includes(`payment-proofs/${resolvedId}/`)) {
            const parts = proofPath.split('/');
            const ownerId = parts.length >= 2 ? parts[1] : null;

            if (ownerId) {
                const { data: pilgrimRecords } = await supabase
                    .from('pilgrims')
                    .select('id, family_head_id')
                    .in('id', [resolvedId, ownerId]);

                if (pilgrimRecords && pilgrimRecords.length === 2) {
                    const selfRecord = pilgrimRecords.find(p => p.id === resolvedId);
                    const ownerRecord = pilgrimRecords.find(p => p.id === ownerId);
                    const selfHead = selfRecord?.family_head_id || resolvedId;
                    const ownerHead = ownerRecord?.family_head_id || ownerId;

                    if (selfHead !== ownerHead) {
                        return { error: "Non autorisé à consulter ce justificatif." };
                    }
                } else {
                    return { error: "Non autorisé à consulter ce justificatif." };
                }
            } else {
                return { error: "Non autorisé à consulter ce justificatif." };
            }
        }
    }

    const { data, error } = await supabase.storage
        .from('pelerin-documents')
        .createSignedUrl(proofPath, 900); // 15 minutes

    if (error || !data?.signedUrl) {
        console.error("Error creating signed URL for proof:", error);
        return { error: "Impossible de générer le lien de consultation du justificatif." };
    }

    return { success: true, signedUrl: data.signedUrl };
}

/**
 * Synthèse financière détaillée pour un pèlerin
 */
export async function getPilgrimPaymentSummary(pilgrimId: string) {
    const supabase = createAdminClient();
    try {
        const { data: pilgrim } = await supabase
            .from('pilgrims')
            .select('package_price')
            .eq('id', pilgrimId)
            .maybeSingle();

        const packagePrice = pilgrim?.package_price != null ? Number(pilgrim.package_price) : 2500;

        const { data: payments, error } = await supabase
            .from('payments')
            .select('*')
            .eq('pilgrim_id', pilgrimId)
            .order('created_at', { ascending: false });

        if (error) throw error;

        const allPayments = payments || [];
        const totalPaid = allPayments
            .filter(p => p.status === 'COMPLETED')
            .reduce((sum, p) => sum + Number(p.amount), 0);

        const totalPending = allPayments
            .filter(p => p.status === 'PENDING')
            .reduce((sum, p) => sum + Number(p.amount), 0);

        const remainingBalance = Math.max(0, packagePrice - totalPaid);

        return {
            success: true,
            packagePrice,
            totalPaid,
            totalPending,
            remainingBalance,
            isPaid: totalPaid >= packagePrice,
            payments: allPayments
        };
    } catch (e: any) {
        console.error("Error fetching pilgrim payment summary:", e);
        return {
            success: false,
            packagePrice: 2500,
            totalPaid: 0,
            totalPending: 0,
            remainingBalance: 2500,
            isPaid: false,
            payments: []
        };
    }
}

export async function getGroups() {
    const isAdmin = await isAdminAuthenticated();
    const supabase = isAdmin ? createAdminClient() : createClient();
    const { data, error } = await supabase
        .from('groups')
        .select('id, name, departure_date, status')
        .order('departure_date', { ascending: true })
        .order('name', { ascending: true });
    
    if (error) {
        console.error("Error fetching groups:", error);
        return [];
    }
    return data;
}

export async function requestRegistration(data: {
    email: string;
    firstName: string;
    familyName: string;
    gender: 'M' | 'F';
    phone?: string;
    message?: string;
    isFormerClient?: boolean;
    wantsLoyaltyBenefits?: boolean;
    desiredGroupId?: string;
}) {
    const supabase = createClient();
    try {
        const cleanEmail = data.email.trim().toLowerCase();

        // 1. Check if profile already exists for this email (dossier pèlerin déjà créé par l'agence)
        const adminClient = createAdminClient();
        const { data: existingProfile } = await adminClient
            .from('profiles')
            .select('id, full_name')
            .ilike('email', cleanEmail)
            .maybeSingle();

        if (existingProfile) {
            return {
                alreadyRegistered: true,
                error: "Votre dossier a déjà été créé par notre agence ! Vous pouvez vous connecter directement en entrant votre adresse e-mail dans l'onglet Connexion."
            };
        }

        // 2. Check if a registration request already exists
        const { data: existingRequest } = await supabase
            .from('registration_requests')
            .select('id, status')
            .ilike('email', cleanEmail)
            .maybeSingle();

        if (existingRequest) {
            return { error: "Une demande de renseignement pour cette adresse e-mail a déjà été soumise et est en cours d'étude par l'agence." };
        }

        const { error } = await supabase
            .from('registration_requests')
            .insert({
                email: cleanEmail,
                first_name: data.firstName,
                family_name: data.familyName,
                gender: data.gender,
                phone: data.phone || null,
                message: data.message || null,
                is_former_client: data.isFormerClient || false,
                wants_loyalty_benefits: data.wantsLoyaltyBenefits || false,
                group_id: data.desiredGroupId || null,
                status: 'PENDING'
            });

        if (error) {
            if (error.code === '23505') {
                return {
                    alreadyRegistered: true,
                    error: "Votre dossier ou demande existe déjà. Veuillez vous connecter avec votre adresse e-mail."
                };
            }
            throw error;
        }

        // Fetch desired group name if any
        let groupName = 'Non spécifié';
        if (data.desiredGroupId) {
            const { data: grp } = await supabase
                .from('groups')
                .select('name')
                .eq('id', data.desiredGroupId)
                .single();
            if (grp) groupName = grp.name;
        }

        // Notification par e-mail à l'agence
        const resendKey = process.env.RESEND_API_KEY;
        if (resendKey) {
            try {
                await fetch('https://api.resend.com/emails', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${resendKey}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        from: `${BRAND_NAME} <onboarding@resend.dev>`,
                        to: BRAND_EMAIL,
                        subject: `Nouvelle demande de renseignement - ${BRAND_NAME}`,
                        html: `
                            <div style="font-family: sans-serif; padding: 20px; color: #1a1f2e;">
                                <h2 style="color: #a8843a; border-bottom: 2px solid #efe6d6; padding-bottom: 10px;">Nouvelle demande de renseignement</h2>
                                <p style="font-size: 14px;">Un prospect a soumis une demande sur le portail <strong>${BRAND_NAME}</strong> :</p>
                                <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold; width: 150px;">Nom complet :</td>
                                        <td style="padding: 8px 0;">${data.firstName} ${data.familyName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold;">E-mail :</td>
                                        <td style="padding: 8px 0;"><a href="mailto:${data.email}">${data.email}</a></td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold;">Téléphone :</td>
                                        <td style="padding: 8px 0;">${data.phone || 'Non renseigné'}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold;">Genre :</td>
                                        <td style="padding: 8px 0;">${data.gender === 'M' ? 'Homme' : 'Femme'}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold;">Départ ciblé :</td>
                                        <td style="padding: 8px 0; font-weight: bold; color: #a8843a;">${groupName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold;">Ancien client :</td>
                                        <td style="padding: 8px 0;">${data.isFormerClient ? 'Oui' : 'Non'}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold;">Suivi fidélité :</td>
                                        <td style="padding: 8px 0;">${data.wantsLoyaltyBenefits ? 'Oui' : 'Non'}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 8px 0; font-weight: bold; vertical-align: top;">Message :</td>
                                        <td style="padding: 8px 0; white-space: pre-wrap;">${data.message || 'Aucun message'}</td>
                                    </tr>
                                </table>
                                <div style="margin-top: 25px; padding-top: 15px; border-top: 1px solid #efe6d6;">
                                    <a href="${BRAND_SITE_URL}/backoffice/concierge" style="background-color: #1a1f2e; color: #d7b56d; padding: 10px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Accéder au Backoffice</a>
                                </div>
                            </div>
                        `,
                    }),
                });
            } catch (emailErr) {
                console.error("Erreur lors de l'envoi de la notification par e-mail:", emailErr);
            }
        } else {
            console.log(`[Notification Email Simulée] Nouvelle demande enregistrée (voyage : ${groupName}).`);
        }

        return { success: true };
    } catch (e: any) {
        console.error("Error submitting registration request:", e);
        return { error: e.message || "Erreur lors de la soumission de la demande." };
    }
}

const nusukRateLimitMap = new Map<string, { count: number; resetAt: number }>();

function escapeHtmlSafe(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export async function submitNusukInquiryAction(rawData: NusukInquiryInput): Promise<{
    success?: boolean;
    whatsappUrl?: string;
    savedToBackoffice?: boolean;
    error?: string;
}> {
    try {
        // 1. Honeypot anti-bot
        if (rawData.website && rawData.website.trim().length > 0) {
            return { error: "Requête rejetée." };
        }

        // 2. Rate limiting par IP (max 5 demandes / 10 minutes)
        let clientIp = 'local';
        try {
            const hdrs = headers();
            const forwarded = hdrs.get('x-forwarded-for');
            clientIp = forwarded ? forwarded.split(',')[0].trim() : (hdrs.get('x-real-ip') || 'local');
        } catch {
            clientIp = 'local';
        }

        const now = Date.now();
        const existingRate = nusukRateLimitMap.get(clientIp);
        if (existingRate && now < existingRate.resetAt) {
            if (existingRate.count >= 5) {
                return { error: "Trop de tentatives rapprochées. Veuillez patienter quelques minutes ou nous écrire directement sur WhatsApp." };
            }
            existingRate.count += 1;
        } else {
            nusukRateLimitMap.set(clientIp, { count: 1, resetAt: now + 10 * 60 * 1000 });
        }

        // 3. Validation stricte Zod
        const parsed = NusukInquirySchema.safeParse(rawData);
        if (!parsed.success) {
            const firstIssue = parsed.error.issues[0];
            return { error: firstIssue?.message || "Veuillez vérifier les champs obligatoires du formulaire." };
        }

        const input = parsed.data;
        const backofficeMessage = buildNusukBackofficeMessage(input);
        const whatsappUrl = buildNusukWhatsAppUrl(input);

        // 4. Normalisation de l'e-mail (ou identifiant technique si e-mail facultatif omis)
        const rawEmail = input.email ? input.email.trim().toLowerCase() : '';
        const phoneDigits = input.phone.replace(/\D/g, '').slice(-10) || '0000';
        const shortId = crypto.randomBytes(3).toString('hex');
        const dbEmail = rawEmail || `sans-email-${phoneDigits}-${shortId}@devis.nusukalsalam.local`;

        let savedToBackoffice = false;
        try {
            const hasServiceKey = Boolean(
                process.env.SUPABASE_SERVICE_ROLE_KEY &&
                !process.env.SUPABASE_SERVICE_ROLE_KEY.includes('your-new-supabase')
            );
            const db = hasServiceKey ? createAdminClient() : createClient();

            let isExistingClient = false;
            if (rawEmail) {
                const { data: existingProfile } = await db
                    .from('profiles')
                    .select('id')
                    .ilike('email', rawEmail)
                    .maybeSingle();
                if (existingProfile) {
                    isExistingClient = true;
                }
            }

            const finalMessage = isExistingClient
                ? `[Client déjà inscrit dans la base ${BRAND_NAME}]\n${backofficeMessage}`
                : backofficeMessage;

            let saved = false;
            if (rawEmail && hasServiceKey) {
                const { data: existingReq } = await db
                    .from('registration_requests')
                    .select('id, message')
                    .ilike('email', rawEmail)
                    .maybeSingle();

                if (existingReq) {
                    const combinedMessage = existingReq.message
                        ? `${finalMessage}\n\n--- Historique précédent ---\n${existingReq.message}`.slice(0, 3500)
                        : finalMessage;

                    const { error: updateErr } = await db
                        .from('registration_requests')
                        .update({
                            first_name: input.firstName,
                            family_name: input.familyName,
                            gender: input.gender,
                            phone: input.phone,
                            message: combinedMessage,
                            is_former_client: isExistingClient,
                            status: 'PENDING',
                        })
                        .eq('id', existingReq.id);

                    if (!updateErr) {
                        saved = true;
                    }
                }
            }

            if (!saved) {
                const { error: insertErr } = await db
                    .from('registration_requests')
                    .insert({
                        email: dbEmail,
                        first_name: input.firstName,
                        family_name: input.familyName,
                        gender: input.gender,
                        phone: input.phone,
                        message: finalMessage,
                        is_former_client: isExistingClient,
                        wants_loyalty_benefits: false,
                        group_id: null,
                        status: 'PENDING',
                    });

                if (insertErr) {
                    if (insertErr.code === '23505' && rawEmail.includes('@')) {
                        const [localPart, domainPart] = rawEmail.split('@');
                        const taggedEmail = `${localPart}+devis${shortId}@${domainPart}`;
                        const { error: retryErr } = await db
                            .from('registration_requests')
                            .insert({
                                email: taggedEmail,
                                first_name: input.firstName,
                                family_name: input.familyName,
                                gender: input.gender,
                                phone: input.phone,
                                message: finalMessage,
                                is_former_client: isExistingClient,
                                wants_loyalty_benefits: false,
                                group_id: null,
                                status: 'PENDING',
                            });
                        if (retryErr) throw retryErr;
                    } else {
                        throw insertErr;
                    }
                }
            }
            savedToBackoffice = true;

            const resendKey = process.env.RESEND_API_KEY;
            if (resendKey) {
                try {
                    await fetch('https://api.resend.com/emails', {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${resendKey}`,
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            from: `${BRAND_NAME} <onboarding@resend.dev>`,
                            to: BRAND_EMAIL,
                            subject: `Nouveau devis ${escapeHtmlSafe(input.category)} — ${escapeHtmlSafe(input.formulaTitle)}`,
                            html: `
                                <div style="font-family: sans-serif; padding: 20px; color: #1a1f2e;">
                                    <h2 style="color: #a8843a; border-bottom: 2px solid #efe6d6; padding-bottom: 10px;">
                                        Nouvelle demande de devis — ${BRAND_NAME}
                                    </h2>
                                    <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                                        <tr>
                                            <td style="padding: 8px 0; font-weight: bold; width: 170px;">Nom complet :</td>
                                            <td style="padding: 8px 0;">${escapeHtmlSafe(input.firstName)} ${escapeHtmlSafe(input.familyName)} (${input.gender === 'M' ? 'Homme' : 'Femme'})</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 8px 0; font-weight: bold;">Téléphone / WhatsApp :</td>
                                            <td style="padding: 8px 0;">${escapeHtmlSafe(input.phone)}</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 8px 0; font-weight: bold;">E-mail :</td>
                                            <td style="padding: 8px 0;">${rawEmail ? escapeHtmlSafe(rawEmail) : 'Non renseigné'}</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 8px 0; font-weight: bold;">Prestation :</td>
                                            <td style="padding: 8px 0; font-weight: bold; color: #a8843a;">${escapeHtmlSafe(input.formulaTitle)}</td>
                                        </tr>
                                        <tr>
                                            <td style="padding: 8px 0; font-weight: bold; vertical-align: top;">Détails :</td>
                                            <td style="padding: 8px 0; white-space: pre-wrap;">${escapeHtmlSafe(finalMessage)}</td>
                                        </tr>
                                    </table>
                                </div>
                            `,
                        }),
                    });
                } catch {
                    // Ignore SMTP unavailability
                }
            }

            try {
                revalidatePath('/backoffice/concierge');
            } catch {
                // Ignored outside Next request context
            }
        } catch (dbErr: any) {
            if (dbErr?.message?.includes('Configuration Supabase manquante')) {
                return { success: true, whatsappUrl, savedToBackoffice: false };
            }
            throw dbErr;
        }

        return { success: true, whatsappUrl, savedToBackoffice };
    } catch (e: any) {
        console.error("Error in submitNusukInquiryAction:", e?.code || 'ERR_SUBMIT');
        return { error: "Une erreur technique est survenue lors de l'enregistrement. Vous pouvez réessayer ou nous écrire directement sur WhatsApp." };
    }
}

export async function getRegistrationRequests() {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) throw new Error("Non autorisé");

    const supabase = createAdminClient();
    const { data, error } = await supabase
        .from('registration_requests')
        .select(`
            *,
            groups (
                name
            )
        `)
        .eq('status', 'PENDING')
        .order('created_at', { ascending: false });

    if (error) {
        console.error("Error fetching registration requests:", error);
        return [];
    }
    return data;
}

export async function approveRegistrationRequest(requestId: string, groupId?: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        // 1. Get request details
        const { data: request, error: fetchError } = await supabase
            .from('registration_requests')
            .select('*')
            .eq('id', requestId)
            .single();

        if (fetchError || !request) {
            throw new Error("Demande introuvable");
        }

        const supabaseAdmin = createAdminClient();
        let pilgrimId: string = crypto.randomUUID();

        // 1.5 Créer ou associer le compte d'authentification Supabase
        if (request.email) {
            const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
                email: request.email,
                email_confirm: true
            });

            if (authError) {
                if (authError.message.includes("already registered") || authError.status === 422) {
                    const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers();
                    if (!listError && listData?.users) {
                        const matchedUser = listData.users.find(u => u.email === request.email);
                        if (matchedUser) {
                            pilgrimId = matchedUser.id;
                        } else {
                            throw authError;
                        }
                    } else {
                        throw authError;
                    }
                } else {
                    throw authError;
                }
            } else if (authUser?.user) {
                pilgrimId = authUser.user.id;
            }
        }

        const normalizedRequestEmail = request.email ? request.email.trim().toLowerCase() : null;

        // 2. Vérifier si le profil existe déjà avant d'insérer
        const { data: existingProfile } = await supabase
            .from('profiles')
            .select('id')
            .ilike('email', request.email)
            .single();

        if (existingProfile) {
            // Mettre à jour l'ID si nécessaire ou réutiliser l'ID existant
            pilgrimId = existingProfile.id;
        } else {
            // Insérer dans profiles
            const { error: profileError } = await supabase
                .from('profiles')
                .insert({
                    id: pilgrimId,
                    full_name: `${request.first_name} ${request.family_name}`,
                    family_name: request.family_name,
                    gender: request.gender,
                    role: 'PILGRIM',
                    visa_status: 'PENDING',
                    checkin_done: false,
                    email: normalizedRequestEmail
                });

            if (profileError) throw profileError;
        }

        // 3. Vérifier si le pèlerin existe déjà dans la table pilgrims
        const { data: existingPilgrim } = await supabase
            .from('pilgrims')
            .select('id')
            .eq('id', pilgrimId)
            .single();

        if (!existingPilgrim) {
            const { error: pilgrimError } = await supabase
                .from('pilgrims')
                .insert({
                    id: pilgrimId,
                    group_id: groupId || null
                });

            if (pilgrimError) throw pilgrimError;
        }

        // 4. Update request status
        const { error: updateError } = await supabase
            .from('registration_requests')
            .update({ status: 'APPROVED' })
            .eq('id', requestId);

        if (updateError) throw updateError;

        revalidatePath('/backoffice/concierge');
        return { success: true };
    } catch (e: any) {
        console.error("Error approving registration request:", e);
        return { error: e.message || "Erreur lors de la validation." };
    }
}

export async function rejectRegistrationRequest(requestId: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('registration_requests')
            .update({ status: 'REJECTED' })
            .eq('id', requestId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        return { success: true };
    } catch (e: any) {
        console.error("Error rejecting registration request:", e);
        return { error: e.message || "Erreur lors du rejet de la demande." };
    }
}

export async function getGroupsDetailed() {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return [];
    const supabase = createAdminClient();
    
    // 1. Fetch groups with pilgrims count
    const { data: groups, error: groupsError } = await supabase
        .from('groups')
        .select(`
            id,
            name,
            departure_date,
            status,
            flyer_path,
            price,
            flight_type,
            formula_type,
            is_featured,
            pilgrims (id)
        `)
        .order('departure_date', { ascending: true });

    if (groupsError) {
        console.error("Error fetching detailed groups:", groupsError);
        return [];
    }

    if (!groups || groups.length === 0) {
        return [];
    }

    const groupIds = groups.map(g => g.id);

    // 2. Fetch group logistics separately
    const { data: logisticsData, error: logisticsError } = await supabase
        .from('group_logistics')
        .select('group_id, flight_departure_id, flight_return_id')
        .in('group_id', groupIds);

    if (logisticsError) {
        console.error("Error fetching group logistics:", logisticsError);
    }

    // 3. Fetch group hotel stays separately
    const { data: staysData, error: staysError } = await supabase
        .from('group_hotel_stays')
        .select('group_id, hotel_id')
        .in('group_id', groupIds);

    if (staysError) {
        console.error("Error fetching group hotel stays:", staysError);
    }

    // 4. Fetch all hotels to determine their cities for mapping Makkah vs Madinah
    const { data: hotelsData, error: hotelsError } = await supabase
        .from('hotels')
        .select('id, city');

    if (hotelsError) {
        console.error("Error fetching hotels:", hotelsError);
    }

    const hotelsMap = new Map((hotelsData || []).map(h => [h.id, h]));
    const logisticsMap = new Map((logisticsData || []).map(l => [l.group_id, l]));
    
    // Group stays by group_id
    const staysByGroup = new Map<string, any[]>();
    (staysData || []).forEach(s => {
        if (!staysByGroup.has(s.group_id)) {
            staysByGroup.set(s.group_id, []);
        }
        staysByGroup.get(s.group_id)!.push({
            hotel_id: s.hotel_id,
            hotels: hotelsMap.get(s.hotel_id)
        });
    });

    return groups.map((g: any) => {
        const logistics = logisticsMap.get(g.id) || null;
        const stays = staysByGroup.get(g.id) || [];
        
        const makkahStay = stays.find((s: any) => s.hotels?.city?.toUpperCase() === 'MAKKAH') || stays[0];
        const madinahStay = stays.find((s: any) => s.hotels?.city?.toUpperCase() === 'MADINAH') || stays[1];

        return {
            id: g.id,
            name: g.name,
            date: g.departure_date,
            status: g.status,
            pelerinCount: g.pilgrims?.length || 0,
            flightDepartureId: logistics?.flight_departure_id || '',
            flightReturnId: logistics?.flight_return_id || '',
            makkahHotelId: makkahStay?.hotel_id || '',
            madinahHotelId: madinahStay?.hotel_id || '',
            flyerPath: g.flyer_path || '',
            price: g.price || null,
            flightType: g.flight_type || 'DIRECT',
            formulaType: g.formula_type || 'CLASSIQUE',
            isFeatured: g.is_featured || false
        };
    });
}

export async function getAvailableFlightsAndHotels() {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { flights: [], hotels: [] };
    const supabase = createAdminClient();
    try {
        const { data: flights } = await supabase
            .from('flights')
            .select(`
                id,
                type,
                flight_segments (
                    airline,
                    flight_number,
                    departure_airport,
                    arrival_airport,
                    departure_time
                )
            `)
            .order('created_at', { ascending: false });

        const { data: hotels } = await supabase
            .from('hotels')
            .select('id, name, city')
            .order('name', { ascending: true });

        return {
            flights: flights || [],
            hotels: hotels || []
        };
    } catch (e) {
        console.error("Error fetching available flights and hotels:", e);
        return { flights: [], hotels: [] };
    }
}

export async function createGroupAction(data: { 
    name: string; 
    departureDate: string; 
    status: string;
    flightDepartureId?: string;
    flightReturnId?: string;
    hotelIds?: string[];
    flyerPath?: string;
    price?: number;
    flightType?: 'DIRECT' | 'LAYOVER';
    formulaType?: string;
    isFeatured?: boolean;
}) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    let agencyId: string | null = null;
    const { data: adminProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', 'SUPER_ADMIN')
        .limit(1)
        .single();
    
    if (adminProfile?.id) {
        agencyId = adminProfile.id;
    }

    const { data: group, error } = await supabase
        .from('groups')
        .insert({
            agency_id: agencyId,
            name: data.name,
            departure_date: data.departureDate,
            status: data.status,
            flyer_path: data.flyerPath || null,
            price: data.price || null,
            flight_type: data.flightType || 'DIRECT',
            formula_type: data.formulaType || 'CLASSIQUE',
            is_featured: data.isFeatured || false
        })
        .select()
        .single();

    if (error) {
        console.error("Error creating group:", error);
        return { error: error.message || "Erreur de création de groupe" };
    }

    if (data.flightDepartureId || data.flightReturnId) {
        await supabase
            .from('group_logistics')
            .insert({
                group_id: group.id,
                flight_departure_id: data.flightDepartureId || null,
                flight_return_id: data.flightReturnId || null
            });
    }

    if (data.hotelIds && data.hotelIds.length > 0) {
        const { data: staysHotels } = await supabase
            .from('hotels')
            .select('id, city')
            .in('id', data.hotelIds);

        for (const h of (staysHotels || [])) {
            const isMakkah = h.city?.toUpperCase() === 'MAKKAH';
            const checkIn = isMakkah
                ? new Date(data.departureDate).toISOString()
                : new Date(new Date(data.departureDate).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
            const checkOut = isMakkah
                ? new Date(new Date(data.departureDate).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
                : new Date(new Date(data.departureDate).getTime() + 12 * 24 * 60 * 60 * 1000).toISOString();

            await supabase
                .from('group_hotel_stays')
                .insert({
                    group_id: group.id,
                    hotel_id: h.id,
                    check_in: checkIn,
                    check_out: checkOut
                });
        }
    }

    revalidatePath('/backoffice/groups');
    revalidatePath('/');
    return { success: true, group };
}

export async function updateGroupAction(id: string, data: { 
    name: string; 
    departureDate: string; 
    status: string;
    flightDepartureId?: string;
    flightReturnId?: string;
    hotelIds?: string[];
    flyerPath?: string;
    price?: number;
    flightType?: 'DIRECT' | 'LAYOVER';
    formulaType?: string;
    isFeatured?: boolean;
}) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    const updatePayload: any = {
        name: data.name,
        departure_date: data.departureDate,
        status: data.status
    };
    if (data.flyerPath !== undefined) {
        updatePayload.flyer_path = data.flyerPath;
    }
    if (data.price !== undefined) {
        updatePayload.price = data.price;
    }
    if (data.flightType !== undefined) {
        updatePayload.flight_type = data.flightType;
    }
    if (data.formulaType !== undefined) {
        updatePayload.formula_type = data.formulaType;
    }
    if (data.isFeatured !== undefined) {
        updatePayload.is_featured = data.isFeatured;
    }

    const { error } = await supabase
        .from('groups')
        .update(updatePayload)
        .eq('id', id);

    if (error) {
        console.error("Error updating group:", error);
        return { error: error.message || "Erreur de mise à jour du groupe" };
    }

    const { data: existingLogistics } = await supabase
        .from('group_logistics')
        .select('group_id')
        .eq('group_id', id)
        .single();

    if (existingLogistics) {
        await supabase
            .from('group_logistics')
            .update({
                flight_departure_id: data.flightDepartureId || null,
                flight_return_id: data.flightReturnId || null
            })
            .eq('group_id', id);
    } else if (data.flightDepartureId || data.flightReturnId) {
        await supabase
            .from('group_logistics')
            .insert({
                group_id: id,
                flight_departure_id: data.flightDepartureId || null,
                flight_return_id: data.flightReturnId || null
            });
    }

    await supabase
        .from('group_hotel_stays')
        .delete()
        .eq('group_id', id);

    if (data.hotelIds && data.hotelIds.length > 0) {
        const { data: staysHotels } = await supabase
            .from('hotels')
            .select('id, city')
            .in('id', data.hotelIds);

        for (const h of (staysHotels || [])) {
            const isMakkah = h.city?.toUpperCase() === 'MAKKAH';
            const checkIn = isMakkah
                ? new Date(data.departureDate).toISOString()
                : new Date(new Date(data.departureDate).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
            const checkOut = isMakkah
                ? new Date(new Date(data.departureDate).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString()
                : new Date(new Date(data.departureDate).getTime() + 12 * 24 * 60 * 60 * 1000).toISOString();

            await supabase
                .from('group_hotel_stays')
                .insert({
                    group_id: id,
                    hotel_id: h.id,
                    check_in: checkIn,
                    check_out: checkOut
                });
        }
    }

    revalidatePath('/backoffice/groups');
    revalidatePath('/');
    return { success: true };
}

export async function deleteGroupAction(id: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    await supabase.from('group_hotel_stays').delete().eq('group_id', id);
    await supabase.from('group_logistics').delete().eq('group_id', id);

    const { error } = await supabase
        .from('groups')
        .delete()
        .eq('id', id);

    if (error) {
        console.error("Error deleting group:", error);
        return { error: error.message || "Erreur de suppression du groupe" };
    }

    revalidatePath('/backoffice/groups');
    revalidatePath('/');
    return { success: true };
}

export async function getGroupFlyerUrlAction(filePath: string) {
    const supabase = createAdminClient();
    try {
        const { data, error } = await supabase
            .storage
            .from('group-flyers')
            .createSignedUrl(filePath, 900); // 15 minutes

        if (error) throw error;
        return { success: true, url: data.signedUrl };
    } catch (e: any) {
        console.error("Error getting signed flyer URL:", e);
        return { error: e.message || "Erreur lors de la génération de l'accès au flyer" };
    }
}

export async function uploadGroupFlyerAction(formData: FormData) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const file = formData.get('flyer') as File;
    if (!file) return { error: "Aucun fichier fourni" };

    // Validate size and format via unified strict whitelist (Anti-XSS SVG/HTML)
    const fileCheck = validateUploadedFile(file, 5 * 1024 * 1024);
    if (!fileCheck.valid) {
        return { error: fileCheck.error };
    }

    const supabase = createAdminClient();
    try {
        const fileExt = fileCheck.cleanExt || 'pdf';
        const filePath = `flyers/flyer_${Date.now()}.${fileExt}`;
        const fileBuffer = Buffer.from(await file.arrayBuffer());

        const { error: uploadError } = await supabase.storage
            .from('group-flyers')
            .upload(filePath, fileBuffer, {
                contentType: fileCheck.resolvedMime,
                duplex: 'half'
            });

        if (uploadError) throw uploadError;

        return { success: true, path: filePath };
    } catch (e: any) {
        console.error("Error in uploadGroupFlyerAction:", e);
        return { error: e.message || "Erreur lors de l'upload du flyer" };
    }
}

function decompressPdfStreams(buffer: Buffer): string {
    let text = "";
    let pos = 0;
    try {
        while (true) {
            const streamStart = buffer.indexOf('stream', pos);
            if (streamStart === -1) break;
            
            const streamEnd = buffer.indexOf('endstream', streamStart);
            if (streamEnd === -1) break;
            
            const dictStart = buffer.lastIndexOf('<<', streamStart);
            if (dictStart !== -1 && dictStart < streamStart) {
                const dict = buffer.toString('ascii', dictStart, streamStart);
                if (dict.includes('/FlateDecode')) {
                    let dataStart = streamStart + 6;
                    if (buffer[dataStart] === 13) dataStart++;
                    if (buffer[dataStart] === 10) dataStart++;
                    
                    let dataEnd = streamEnd;
                    if (buffer[dataEnd - 1] === 10) dataEnd--;
                    if (buffer[dataEnd - 1] === 13) dataEnd--;
                    
                    try {
                        const compressedData = buffer.subarray(dataStart, dataEnd);
                        const decompressed = zlib.inflateSync(compressedData);
                        text += decompressed.toString('utf-8') + " ";
                    } catch (e) {
                        // ignore inflation errors for binary streams
                    }
                }
            }
            pos = streamEnd + 9;
        }
    } catch (err) {
        console.error("PDF Decompress stream error", err);
    }
    
    try {
        const rawContent = buffer.toString('binary');
        const parenRegex = /\(([^)]+)\)/g;
        let match;
        let count = 0;
        while ((match = parenRegex.exec(rawContent)) !== null && count < 2000) {
            text += match[1] + " ";
            count++;
        }
    } catch (err) {
        console.error("PDF Paren strings extraction error", err);
    }
    
    return text;
}

function safeParseJSON(text: string): any {
    const trimmed = text.trim();
    try {
        return JSON.parse(trimmed);
    } catch (e) {
        // Ignore
    }

    // Replace markdown block syntax
    let cleaned = trimmed.replace(/^```[a-zA-Z]*\s*/i, '').replace(/\s*```$/, '').trim();
    try {
        return JSON.parse(cleaned);
    } catch (e) {
        // Ignore
    }

    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
        const jsonSubstring = trimmed.substring(start, end + 1);
        try {
            return JSON.parse(jsonSubstring);
        } catch (e) {
            // Ignore
        }
    }

    throw new Error("Le format JSON renvoyé par l'IA est invalide ou incomplet.");
}

export async function extractFlightTicketOCR(formData: FormData) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const file = formData.get('ticket') as File;
    if (!file) {
        return { error: "Aucun fichier reçu" };
    }

    // Simulate scanning delay
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const buffer = Buffer.from(await file.arrayBuffer());
    
    // Extract local text
    let rawText = "";
    try {
        rawText = decompressPdfStreams(buffer);
    } catch (e) {
        console.error("Text extraction failed", e);
    }

    const openrouterKey = process.env.OPENROUTER_API_KEY;

    if (openrouterKey) {
        console.log("Using OpenRouter API with google/gemini-2.5-flash...");
        try {
            let userContent: any[] = [];
            const mimeType = file.type || "application/pdf";

            if (rawText && rawText.trim().length > 30) {
                userContent.push({
                    type: "text",
                    text: `Voici le contenu textuel extrait du billet d'avion : \n\n${rawText}\n\nExtrais TOUS les segments de vol présents dans ce billet d'avion. Donne uniquement l'objet JSON brut (sans bloc de code markdown, pas de \`\`\`json) avec les clés exactes : segments (un tableau d'objets, chaque objet ayant les clés exactes: flight_number, airline, departure_airport [IATA 3 lettres], arrival_airport [IATA 3 lettres], departure_time [format ISO YYYY-MM-DDTHH:MM:SS], arrival_time [format ISO YYYY-MM-DDTHH:MM:SS]), baggage_policy (politique de bagage globale extraite, ex: '2 x 23kg'), et pnr (le code de réservation ou dossier PNR s'il existe dans le billet, ex: 'ABC12D').`
                });
            } else {
                const base64Data = buffer.toString('base64');
                userContent.push({
                    type: "text",
                    text: "Extrais TOUS les segments de vol présents dans ce billet d'avion en format JSON. Donne uniquement l'objet JSON brut (sans bloc de code markdown, pas de \`\`\`json) avec les clés exactes : segments (un tableau d'objets, chaque objet ayant les clés exactes: flight_number, airline, departure_airport [IATA 3 lettres], arrival_airport [IATA 3 lettres], departure_time [format ISO YYYY-MM-DDTHH:MM:SS], arrival_time [format ISO YYYY-MM-DDTHH:MM:SS]), baggage_policy (politique de bagage globale extraite, ex: '2 x 23kg'), et pnr (le code de réservation ou dossier PNR s'il existe dans le billet, ex: 'ABC12D')."
                });
                userContent.push({
                    type: "image_url",
                    image_url: {
                        url: `data:${mimeType};base64,${base64Data}`
                    }
                });
            }

            const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${openrouterKey}`,
                    "Content-Type": "application/json",
                    "HTTP-Referer": BRAND_SITE_URL,
                    "X-Title": BRAND_NAME
                },
                body: JSON.stringify({
                    model: "google/gemini-2.5-flash",
                    messages: [
                        {
                            role: "user",
                            content: userContent
                        }
                    ]
                })
            });

            if (!response.ok) {
                const errText = await response.text();
                console.error("OpenRouter API Error details:", errText);
                throw new Error("Erreur de l'API OpenRouter");
            }

            const jsonRes = await response.json();
            
            // Check for OpenRouter error payload
            if (jsonRes.error) {
                console.error("OpenRouter API returned error payload:", jsonRes.error);
                return { error: `Erreur API OpenRouter : ${jsonRes.error.message || "Problème d'allocation ou crédit"}` };
            }

            const textResponse = jsonRes.choices?.[0]?.message?.content;
            if (textResponse) {
                const parsedData = safeParseJSON(textResponse);
                
                let flightSegments = [];
                if (parsedData.segments && Array.isArray(parsedData.segments)) {
                    flightSegments = parsedData.segments;
                } else if (parsedData.flight_number || parsedData.airline) {
                    flightSegments = [parsedData];
                }
                
                const firstSeg = flightSegments[0] || {};

                return {
                    success: true,
                    data: {
                        flight_number: firstSeg.flight_number || parsedData.flight_number || "TK1822",
                        airline: firstSeg.airline || parsedData.airline || "Turkish Airlines",
                        departure_airport: firstSeg.departure_airport || parsedData.departure_airport || "CDG",
                        arrival_airport: firstSeg.arrival_airport || parsedData.arrival_airport || "JED",
                        departure_time: firstSeg.departure_time || parsedData.departure_time || "2026-06-25T11:15:00",
                        arrival_time: firstSeg.arrival_time || parsedData.arrival_time || "2026-06-25T19:30:00",
                        baggage_policy: parsedData.baggage_policy || "2 x 23kg",
                        pnr: parsedData.pnr || "",
                        segments: flightSegments.map((s: any) => ({
                            flight_number: s.flight_number || "TK1822",
                            airline: s.airline || "Turkish Airlines",
                            departure_airport: s.departure_airport || "CDG",
                            arrival_airport: s.arrival_airport || "JED",
                            departure_time: s.departure_time || "2026-06-25T11:15:00",
                            arrival_time: s.arrival_time || "2026-06-25T19:30:00"
                        }))
                    }
                };
            }
        } catch (e: any) {
            console.error("Failed to parse ticket using OpenRouter API", e);
            return { error: `Erreur d'analyse par l'IA : ${e.message || "Erreur de format"}` };
        }
    } else {
        return {
            error: "L'assistant OCR nécessite la variable serveur OPENROUTER_API_KEY (non configurée sur Vercel). Vous pouvez saisir le vol manuellement ci-dessous ou ajouter la clé API."
        };
    }
    
    try {
        rawText = decompressPdfStreams(buffer);
    } catch (e) {
        console.error("Text extraction failed", e);
    }

    const lowerText = (file.name + " " + rawText).toLowerCase();
    
    // Heuristics/OCR parser
    let airline = "Turkish Airlines";
    let flight_number = "TK1822";
    let departure_airport = "CDG";
    let arrival_airport = "JED";
    let departure_time = "2026-06-25T11:15:00";
    let arrival_time = "2026-06-25T19:30:00";
    let baggage_policy = "2 x 23kg inclus + 8kg en cabine";

    // 1. Detect Airline
    if (lowerText.includes("saudia") || lowerText.includes("saudi") || lowerText.includes("sv ")) {
        airline = "Saudi Arabian Airlines";
        flight_number = "SV126";
        departure_airport = "CDG";
        arrival_airport = "MED";
        baggage_policy = "2 x 23kg inclus + 10kg en cabine";
    } else if (lowerText.includes("royal air maroc") || lowerText.includes("maroc") || lowerText.includes("ram") || lowerText.includes("at ")) {
        airline = "Royal Air Maroc";
        flight_number = "AT257";
        departure_airport = "ORY";
        arrival_airport = "JED";
        baggage_policy = "1 x 23kg inclus + 5kg en cabine";
    } else if (lowerText.includes("air france") || lowerText.includes("af ")) {
        airline = "Air France";
        flight_number = "AF266";
        baggage_policy = "2 x 23kg inclus";
    } else if (lowerText.includes("egyptair") || lowerText.includes("egypt air") || lowerText.includes("ms ")) {
        airline = "EgyptAir";
        flight_number = "MS799";
        baggage_policy = "2 x 23kg inclus";
    }

    // 2. Try regex search for flight number
    const flightRegex = /\b(tk|sv|at|af|ms|ek|qr|xy|lh)\s?(\d{2,4})\b/gi;
    const flightMatches = lowerText.match(flightRegex);
    if (flightMatches && flightMatches.length > 0) {
        flight_number = flightMatches[0].toUpperCase().replace(/\s+/g, '');
    } else {
        const fallbackRegex = /(tk|sv|at|af|ms|ek|qr|xy|lh)\s?(\d{2,4})/i;
        const fallbackMatch = lowerText.match(fallbackRegex);
        if (fallbackMatch) {
            flight_number = fallbackMatch[0].toUpperCase().replace(/\s+/g, '');
        }
    }

    // 3. Try regex search for airport codes
    const airportRegex = /\b(CDG|ORY|JED|MED|IST|CMN|CAI|DXB|DOH|LHR)\b/gi;
    const airportMatches = lowerText.match(airportRegex);
    if (airportMatches && airportMatches.length >= 2) {
        const uniqueAirports = Array.from(new Set(airportMatches.map(a => a.toUpperCase())));
        if (uniqueAirports.length >= 2) {
            departure_airport = uniqueAirports[0];
            arrival_airport = uniqueAirports[1];
        }
    }

    // 4. Try regex search for baggage weight
    const baggageRegex = /(\d{1,2})\s?(kg|pc|bags|bagages)/i;
    const baggageMatch = lowerText.match(baggageRegex);
    if (baggageMatch) {
        baggage_policy = baggageMatch[0].toLowerCase() + " inclus";
    } else if (lowerText.includes("2pc") || lowerText.includes("2 pc")) {
        baggage_policy = "2 x 23kg inclus";
    } else if (lowerText.includes("1pc") || lowerText.includes("1 pc")) {
        baggage_policy = "1 x 23kg inclus";
    }

    // 5. Try regex search for dates
    const dateRegex = /(\d{2}[\/\-]\d{2}[\/\-]\d{4})|(\d{4}-\d{2}-\d{2})/g;
    const dateMatches = lowerText.match(dateRegex);
    if (dateMatches && dateMatches.length > 0) {
        const cleanDate = (dateStr: string) => {
            if (dateStr.includes("/")) {
                const parts = dateStr.split("/");
                return `${parts[2]}-${parts[1]}-${parts[0]}`;
            }
            return dateStr;
        };
        const depDate = cleanDate(dateMatches[0]);
        departure_time = `${depDate}T11:15:00`;
        if (dateMatches.length >= 2) {
            const arrDate = cleanDate(dateMatches[1]);
            arrival_time = `${arrDate}T19:30:00`;
        } else {
            arrival_time = `${depDate}T19:30:00`;
        }
    }

    return {
        success: true,
        data: {
            flight_number,
            airline,
            departure_airport,
            arrival_airport,
            departure_time,
            arrival_time,
            baggage_policy,
            segments: [{
                flight_number,
                airline,
                departure_airport,
                arrival_airport,
                departure_time,
                arrival_time
            }]
        }
    };
}

export async function saveIndividualFlightInfo(pilgrimId: string, flightInfo: any) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('pilgrims')
            .update({
                individual_flight_info: flightInfo
            })
            .eq('id', pilgrimId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error saving individual flight info:", e);
        return { error: e.message || "Erreur lors de l'enregistrement des informations de vol" };
    }
}

export async function saveIndividualHotelInfo(pilgrimId: string, hotelInfo: any) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('pilgrims')
            .update({
                individual_hotel_info: hotelInfo
            })
            .eq('id', pilgrimId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error saving individual hotel info:", e);
        return { error: e.message || "Erreur lors de l'enregistrement des informations d'hôtel" };
    }
}

export async function updatePilgrimPackagePrice(pilgrimId: string, price: number) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('pilgrims')
            .update({
                package_price: price
            })
            .eq('id', pilgrimId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true };
    } catch (e: any) {
        console.error("Error updating package price:", e);
        return { error: e.message || "Erreur lors de la mise à jour du prix de la Omra" };
    }
}

export async function linkFamilyMember(headId: string, memberId: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        if (headId === memberId) {
            return { error: "Un pèlerin ne peut pas être son propre accompagnateur de famille." };
        }
        const { error } = await supabase
            .from('pilgrims')
            .update({
                family_head_id: headId
            })
            .eq('id', memberId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        return { success: true };
    } catch (e: any) {
        console.error("Error linking family member:", e);
        return { error: e.message || "Erreur lors de la liaison de famille." };
    }
}

export async function unlinkFamilyMember(memberId: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('pilgrims')
            .update({
                family_head_id: null
            })
            .eq('id', memberId);

        if (error) throw error;

        revalidatePath('/backoffice/concierge');
        return { success: true };
    } catch (e: any) {
        console.error("Error unlinking family member:", e);
        return { error: e.message || "Erreur lors de la suppression de la liaison." };
    }
}

export async function getBackofficeDashboardStats() {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) throw new Error("Non autorisé");

    const supabase = createAdminClient();
    try {
        // 1. Total pèlerins et statuts de visa
        const { data: pilgrimsProfiles } = await supabase
            .from('profiles')
            .select('id, visa_status, checkin_done')
            .eq('role', 'PILGRIM');

        const totalPilgrimsCount = pilgrimsProfiles?.length || 0;
        const approvedVisasCount = pilgrimsProfiles?.filter((p: any) => p.visa_status === 'APPROVED').length || 0;
        const checkedInCount = pilgrimsProfiles?.filter((p: any) => p.checkin_done).length || 0;

        const visaPercentage = totalPilgrimsCount > 0 ? Math.round((approvedVisasCount / totalPilgrimsCount) * 100) : 0;
        const checkinPercentage = totalPilgrimsCount > 0 ? Math.round((checkedInCount / totalPilgrimsCount) * 100) : 0;

        // 2. Alertes d'assistance pèlerins en cours (status OPEN)
        const { count: alertsCount } = await supabase
            .from('assistance_requests')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'OPEN');

        // 3. Rooming assignments
        const { count: assignedCount } = await supabase
            .from('room_assignments')
            .select('*', { count: 'exact', head: true });

        const roomingPercentage = totalPilgrimsCount > 0 ? Math.round(((assignedCount || 0) / totalPilgrimsCount) * 100) : 0;

        // 4. Vols assignés (optimisé en 1 seule requête groupée)
        const { data: pilgrimsFlights } = await supabase
            .from('pilgrims')
            .select('group_id, individual_flight_info');

        const { data: validGroupLogistics } = await supabase
            .from('group_logistics')
            .select('group_id')
            .not('flight_departure_id', 'is', null);

        const groupsWithFlight = new Set((validGroupLogistics || []).map(g => g.group_id));

        let flightAssignedCount = 0;
        if (pilgrimsFlights) {
            for (const p of pilgrimsFlights) {
                if (p.individual_flight_info || (p.group_id && groupsWithFlight.has(p.group_id))) {
                    flightAssignedCount++;
                }
            }
        }
        const flightPercentage = totalPilgrimsCount > 0 ? Math.round((flightAssignedCount / totalPilgrimsCount) * 100) : 0;

        // 5. Finances réelles
        const { data: pilgrimsPrices } = await supabase
            .from('pilgrims')
            .select('package_price');

        const totalExpectedRevenue = pilgrimsPrices && pilgrimsPrices.length > 0 
            ? pilgrimsPrices.reduce((acc, curr) => acc + (Number(curr.package_price) || 0), 0) 
            : 0;

        const { data: completedPayments } = await supabase
            .from('payments')
            .select('amount')
            .eq('status', 'COMPLETED');

        const totalReceived = completedPayments && completedPayments.length > 0 
            ? completedPayments.reduce((acc, curr) => acc + Number(curr.amount), 0) 
            : 0;
        const totalPending = Math.max(0, totalExpectedRevenue - totalReceived);
        const completionRate = totalExpectedRevenue > 0 ? Math.round((totalReceived / totalExpectedRevenue) * 100) : 0;

        // 6. Satisfaction réelle calculée depuis pilgrim_feedbacks
        const { data: feedbacks } = await supabase
            .from('pilgrim_feedbacks')
            .select('overall_rating');

        let satisfactionRating = 'N/A';
        if (feedbacks && feedbacks.length > 0) {
            const sum = feedbacks.reduce((acc, f) => acc + (Number(f.overall_rating) || 0), 0);
            const avg = (sum / feedbacks.length).toFixed(1);
            satisfactionRating = `${avg}/5`;
        }

        // 7. Activités récentes (optimisées par requêtes par lots)
        const { data: recentPayments } = await supabase
            .from('payments')
            .select('amount, created_at, pilgrim_id')
            .eq('status', 'COMPLETED')
            .order('created_at', { ascending: false })
            .limit(3);

        const { data: recentAssignments } = await supabase
            .from('room_assignments')
            .select('created_at, pilgrim_id, room_id')
            .order('created_at', { ascending: false })
            .limit(3);

        const { data: recentRequests } = await supabase
            .from('assistance_requests')
            .select('created_at, pilgrim_id, category, message')
            .order('created_at', { ascending: false })
            .limit(3);

        const allPilgrimIds = Array.from(new Set([
            ...(recentPayments?.map(p => p.pilgrim_id) || []),
            ...(recentAssignments?.map(a => a.pilgrim_id) || []),
            ...(recentRequests?.map(r => r.pilgrim_id) || [])
        ])).filter(Boolean);

        const profileNameMap = new Map<string, string>();
        if (allPilgrimIds.length > 0) {
            const { data: profiles } = await supabase
                .from('profiles')
                .select('id, full_name')
                .in('id', allPilgrimIds);
            if (profiles) {
                for (const pr of profiles) {
                    profileNameMap.set(pr.id, pr.full_name || 'Pèlerin');
                }
            }
        }

        const roomIds = (recentAssignments?.map(a => a.room_id) || []).filter(Boolean);
        const roomHotelMap = new Map<string, string>();
        if (roomIds.length > 0) {
            const { data: rooms } = await supabase
                .from('rooms')
                .select('id, hotel_id, hotels(name)')
                .in('id', roomIds);
            if (rooms) {
                for (const rm of rooms as any[]) {
                    roomHotelMap.set(rm.id, rm.hotels?.name || 'Hôtel');
                }
            }
        }

        const activities: any[] = [];

        if (recentPayments) {
            for (const p of recentPayments) {
                const name = profileNameMap.get(p.pilgrim_id) || "Pèlerin";
                const date = new Date(p.created_at);
                activities.push({
                    msg: `Paiement ${Number(p.amount).toLocaleString('fr-FR')} € reçu de ${name}`,
                    subgroup: "Virement direct",
                    timestamp: date.getTime(),
                    time: formatTimeAgo(date),
                    type: 'FINANCE'
                });
            }
        }

        if (recentAssignments) {
            for (const a of recentAssignments) {
                const name = profileNameMap.get(a.pilgrim_id) || "Pèlerin";
                const hotelName = roomHotelMap.get(a.room_id) || "Hôtel";
                const date = new Date(a.created_at);
                activities.push({
                    msg: `Rooming List : ${name} logé`,
                    subgroup: `Assigné à l'hôtel ${hotelName}`,
                    timestamp: date.getTime(),
                    time: formatTimeAgo(date),
                    type: 'LOG'
                });
            }
        }

        if (recentRequests) {
            for (const r of recentRequests) {
                const name = profileNameMap.get(r.pilgrim_id) || "Pèlerin";
                const date = new Date(r.created_at);
                activities.push({
                    msg: `Demande d'assistance / SOS`,
                    subgroup: `${name} (${r.category}) : "${r.message.substring(0, 30)}${r.message.length > 30 ? '...' : ''}"`,
                    timestamp: date.getTime(),
                    time: formatTimeAgo(date),
                    type: 'COMM'
                });
            }
        }

        activities.sort((a, b) => b.timestamp - a.timestamp);
        const finalActivities = activities.slice(0, 4);

        return {
            kpis: [
                { 
                    label: 'Pèlerins Actifs', 
                    value: totalPilgrimsCount.toLocaleString('fr-FR'), 
                    trend: totalPilgrimsCount > 0 ? `${totalPilgrimsCount} inscrits` : '0 inscrit', 
                    iconName: 'Users', 
                    color: 'text-emerald-600 dark:text-emerald-400' 
                },
                { 
                    label: 'Satisfaction', 
                    value: satisfactionRating, 
                    trend: satisfactionRating !== 'N/A' ? 'Avis réels' : 'Aucun avis', 
                    iconName: 'Star', 
                    color: 'text-amber-600 dark:text-amber-400' 
                },
                { 
                    label: 'Visas Validés', 
                    value: `${visaPercentage}%`, 
                    trend: `${approvedVisasCount}/${totalPilgrimsCount}`, 
                    iconName: 'ShieldCheck', 
                    color: 'text-blue-600 dark:text-blue-400' 
                },
                { 
                    label: 'Alertes', 
                    value: (alertsCount || 0).toString(), 
                    alert: (alertsCount || 0) > 0, 
                    iconName: 'Bell', 
                    color: 'text-red-600 dark:text-red-400' 
                },
            ],
            logistics: [
                { label: 'Vols Assignés', val: flightPercentage, color: 'bg-blue-500' },
                { label: 'Rooming List', val: roomingPercentage, color: 'bg-amber-500' },
                { label: 'Kits Départ', val: checkinPercentage, color: 'bg-emerald-500' },
            ],
            finance: {
                totalRevenue: `${totalExpectedRevenue.toLocaleString('fr-FR')} €`,
                received: `${totalReceived.toLocaleString('fr-FR')} €`,
                pending: `${totalPending.toLocaleString('fr-FR')} €`,
                completion: completionRate
            },
            activities: finalActivities
        };
    } catch (e: any) {
        console.error("Error fetching dashboard statistics:", e);
        throw e;
    }
}

function formatTimeAgo(date: Date): string {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return "À l'instant";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

export async function getNotificationsList() {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) throw new Error("Non autorisé");

    const supabase = createAdminClient();
    try {
        const { data, error } = await supabase
            .from('notifications')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        const resolvedNotifications = [];
        if (data) {
            for (const n of data) {
                let targetName = "Tous les pèlerins";
                if (n.group_id) {
                    const { data: grp } = await supabase
                        .from('groups')
                        .select('name')
                        .eq('id', n.group_id)
                        .maybeSingle();
                    if (grp) targetName = grp.name;
                } else if (n.pilgrim_id) {
                    const { data: prof } = await supabase
                        .from('profiles')
                        .select('full_name')
                        .eq('id', n.pilgrim_id)
                        .maybeSingle();
                    if (prof) targetName = prof.full_name;
                }

                resolvedNotifications.push({
                    id: n.id,
                    group: targetName,
                    type: n.type,
                    msg: n.title,
                    content: n.content,
                    date: formatTimeAgo(new Date(n.created_at)),
                    status: 'Délivré'
                });
            }
        }
        return resolvedNotifications;
    } catch (e) {
        console.error("Error fetching notifications:", e);
        return [];
    }
}

export async function createNotificationAction(data: {
    type: string;
    title: string;
    content: string;
    groupId?: string;
    pilgrimId?: string;
}) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { data: adminProfile } = await supabase
            .from('profiles')
            .select('id')
            .eq('role', 'SUPER_ADMIN')
            .limit(1)
            .single();
        const agencyId = adminProfile?.id || crypto.randomUUID();

        const { error } = await supabase
            .from('notifications')
            .insert({
                agency_id: agencyId,
                group_id: data.groupId || null,
                pilgrim_id: data.pilgrimId || null,
                type: data.type,
                title: data.title,
                content: data.content
            });

        if (error) throw error;

        revalidatePath('/backoffice/notifications');
        if (data.groupId) {
            revalidatePath(`/backoffice/groups/${data.groupId}/notifications`);
        }
        return { success: true };
    } catch (e: any) {
        console.error("Error creating notification:", e);
        return { error: e.message || "Erreur de diffusion." };
    }
}

export async function savePilgrimTransfers(pilgrimId: string, transfersData: any) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        const { error } = await supabase
            .from('pilgrims')
            .update({ land_transfers: transfersData })
            .eq('id', pilgrimId);

        if (error) throw error;

        revalidatePath('/backoffice/logistics/transfers');
        return { success: true };
    } catch (e: any) {
        console.error("Error saving pilgrim transfers:", e);
        return { error: e.message || "Erreur lors de l'enregistrement des transferts." };
    }
}

export async function getLogisticsDefaultsForPilgrim(pilgrimId: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabase = createAdminClient();
    try {
        // 1. Get Pilgrim's group and flight info
        const { data: pilgrim, error: pilgrimError } = await supabase
            .from('pilgrims')
            .select(`
                group_id, 
                individual_flight_info, 
                groups(departure_date)
            `)
            .eq('id', pilgrimId)
            .single();

        if (pilgrimError || !pilgrim) {
            return { error: "Pèlerin introuvable" };
        }

        const defaults: any = {
            arrival_airport: '',
            arrival_time: '',
            arrival_flight: '',
            first_destination: 'MAKKAH',
            makkah_arrival_time: '',
            makkah_departure_time: '',
            madinah_arrival_time: '',
            madinah_departure_time: '',
            airport_name: '',
            airport_departure_time: '',
        };

        // Resolve outbound flight segments
        let outboundSegments: any[] = [];
        let returnSegments: any[] = [];

        if (pilgrim.individual_flight_info) {
            const indFlight = pilgrim.individual_flight_info as any;
            if (indFlight.flights && Array.isArray(indFlight.flights)) {
                outboundSegments = indFlight.flights;
            }
        }

        const groupId = pilgrim.group_id;
        
        // If no individual flight info, look up group flights
        if (outboundSegments.length === 0 && groupId) {
            const { data: groupLogistics } = await supabase
                .from('group_logistics')
                .select('flight_departure_id, flight_return_id')
                .eq('group_id', groupId)
                .maybeSingle();

            if (groupLogistics) {
                if (groupLogistics.flight_departure_id) {
                    const { data: depFlight } = await supabase
                        .from('flights')
                        .select('*, flight_segments(*)')
                        .eq('id', groupLogistics.flight_departure_id)
                        .maybeSingle();
                    if (depFlight && depFlight.flight_segments) {
                        outboundSegments = [...depFlight.flight_segments].sort((a, b) => a.sequence_order - b.sequence_order);
                    }
                }
                if (groupLogistics.flight_return_id) {
                    const { data: retFlight } = await supabase
                        .from('flights')
                        .select('*, flight_segments(*)')
                        .eq('id', groupLogistics.flight_return_id)
                        .maybeSingle();
                    if (retFlight && retFlight.flight_segments) {
                        returnSegments = [...retFlight.flight_segments].sort((a, b) => a.sequence_order - b.sequence_order);
                    }
                }
            }
        }

        // If it was individual flight info, we might want to split outbound and return if possible
        if (pilgrim.individual_flight_info && outboundSegments.length > 0) {
            const saudiAirports = ['JED', 'MED', 'RUH', 'DMM'];
            const toSaudiIndex = outboundSegments.findIndex(s => saudiAirports.includes(s.arrival_airport?.toUpperCase()));
            if (toSaudiIndex !== -1) {
                returnSegments = outboundSegments.slice(toSaudiIndex + 1);
                outboundSegments = outboundSegments.slice(0, toSaudiIndex + 1);
            }
        }

        // 2. Extract outbound arrival info (Airport Arrival)
        if (outboundSegments.length > 0) {
            const lastOutbound = outboundSegments[outboundSegments.length - 1];
            defaults.arrival_airport = lastOutbound.arrival_airport || '';
            defaults.arrival_time = lastOutbound.arrival_time || '';
            defaults.arrival_flight = lastOutbound.flight_number || '';
        }

        // 3. Extract return departure info (Departure to Return Airport)
        if (returnSegments.length > 0) {
            const firstReturn = returnSegments[0];
            defaults.airport_name = firstReturn.departure_airport || '';
            defaults.airport_departure_time = firstReturn.departure_time || '';
        }

        // 4. Extract Makkah / Madinah stays info
        if (groupId) {
            const { data: stays } = await supabase
                .from('group_hotel_stays')
                .select(`
                    check_in, 
                    check_out, 
                    hotels(city)
                `)
                .eq('group_id', groupId);

            if (stays && stays.length > 0) {
                const makkahStay = stays.find(s => {
                    const hotel: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                    return hotel?.city?.toUpperCase() === 'MAKKAH';
                });
                const madinahStay = stays.find(s => {
                    const hotel: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                    return hotel?.city?.toUpperCase() === 'MADINAH';
                });

                if (makkahStay) {
                    defaults.makkah_arrival_time = makkahStay.check_in ? makkahStay.check_in : '';
                    defaults.makkah_departure_time = makkahStay.check_out ? makkahStay.check_out : '';
                }
                if (madinahStay) {
                    defaults.madinah_arrival_time = madinahStay.check_in ? madinahStay.check_in : '';
                    defaults.madinah_departure_time = madinahStay.check_out ? madinahStay.check_out : '';
                }

                // Determine sequence order
                if (makkahStay && madinahStay && makkahStay.check_in && madinahStay.check_in) {
                    const mDate = new Date(makkahStay.check_in);
                    const mdDate = new Date(madinahStay.check_in);
                    if (mdDate < mDate) {
                        defaults.first_destination = 'MADINAH';
                    }
                }
            }

            // Fallback for Makkah arrival if not found: use group departure date
            const groupObj: any = Array.isArray(pilgrim.groups) ? pilgrim.groups[0] : pilgrim.groups;
            if (!defaults.makkah_arrival_time && groupObj?.departure_date) {
                defaults.makkah_arrival_time = groupObj.departure_date;
            }
            if (!defaults.makkah_departure_time && groupObj?.departure_date) {
                defaults.makkah_departure_time = groupObj.departure_date;
            }
        }

        return { success: true, defaults };
    } catch (e: any) {
        console.error("Error getting logistics defaults:", e);
        return { error: e.message || "Erreur de récupération des données par défaut" };
    }
}

export async function uploadVisaDocument(pilgrimId: string, formData: FormData) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const file = formData.get('file') as File;
    if (!file) return { error: "Aucun fichier fourni" };

    // Validation de sécurité hermétique (Anti-XSS SVG/HTML, extensions & MIME hermétiques)
    const fileCheck = validateUploadedFile(file, 10 * 1024 * 1024);
    if (!fileCheck.valid) {
        return { error: fileCheck.error };
    }

    const supabase = createAdminClient();
    try {
        const fileExt = fileCheck.cleanExt || 'pdf';
        const filePath = `visas/${pilgrimId}_visa_${Date.now()}.${fileExt}`;
        const fileBuffer = Buffer.from(await file.arrayBuffer());

        // 1. Upload du document de visa dans le bucket privé 'pelerin-documents'
        const { error: uploadError } = await supabase.storage
            .from('pelerin-documents')
            .upload(filePath, fileBuffer, {
                contentType: fileCheck.resolvedMime,
                duplex: 'half'
            });

        if (uploadError) throw uploadError;

        // 2. Mise à jour de la table profiles avec le chemin d'accès privé
        const { error: profileError } = await supabase
            .from('profiles')
            .update({
                visa_status: 'APPROVED',
                visa_url: filePath
            })
            .eq('id', pilgrimId);

        if (profileError) throw profileError;

        revalidatePath('/backoffice/concierge');
        revalidatePath('/dashboard');
        return { success: true, path: filePath };
    } catch (e: any) {
        console.error("Error in uploadVisaDocument:", e);
        return { error: e.message || "Erreur lors de l'upload du document de visa" };
    }
}

export async function deletePilgrimAction(id: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    const supabaseAdmin = createAdminClient();
    try {
        // 1. Droit à l'oubli RGPD (Art. 17) : Purge physique de tous les fichiers d'identité dans Storage
        // (scans passeports, visas, photos d'identité, justificatifs de paiement)
        await purgePilgrimStorageFiles(supabaseAdmin, id);

        // 2. Nettoyage des paiements associés
        await supabaseAdmin
            .from('payments')
            .delete()
            .eq('pilgrim_id', id);

        // 3. Supprimer de la table pilgrims
        const { error: pilgrimError } = await supabaseAdmin
            .from('pilgrims')
            .delete()
            .eq('id', id);

        if (pilgrimError) throw pilgrimError;

        // 4. Supprimer de la table profiles
        const { error: profileError } = await supabaseAdmin
            .from('profiles')
            .delete()
            .eq('id', id);

        if (profileError) throw profileError;

        // 5. Supprimer de Supabase Auth
        const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(id);
        if (authError && authError.status !== 404) {
            console.error("Auth delete error:", authError);
        }

        revalidatePath('/backoffice/concierge');
        revalidatePath('/backoffice/notifications');
        return { success: true };
    } catch (e: any) {
        console.error("Error in deletePilgrimAction:", e);
        return { error: e.message || "Erreur lors de la suppression du pèlerin" };
    }
}

export async function extractFlightTicketFromText(text: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    if (!text || text.trim().length === 0) {
        return { error: "Texte vide" };
    }

    const openrouterKey = process.env.OPENROUTER_API_KEY;

    if (openrouterKey) {
        console.log("Using OpenRouter API with google/gemini-2.5-flash for text extraction...");
        try {
            const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${openrouterKey}`,
                    "Content-Type": "application/json",
                    "HTTP-Referer": BRAND_SITE_URL,
                    "X-Title": BRAND_NAME
                },
                body: JSON.stringify({
                    model: "google/gemini-2.5-flash",
                    messages: [
                        {
                            role: "user",
                            content: `Voici le texte brut d'un billet d'avion ou plan de vol : \n\n${text}\n\nExtrais TOUS les segments de vol présents. Donne uniquement l'objet JSON brut (sans bloc de code markdown, pas de \`\`\`json) avec les clés exactes : segments (un tableau d'objets, chaque objet ayant les clés exactes: flight_number, airline, departure_airport [IATA 3 lettres], arrival_airport [IATA 3 lettres], departure_time [format ISO YYYY-MM-DDTHH:MM:SS], arrival_time [format ISO YYYY-MM-DDTHH:MM:SS]), baggage_policy (politique de bagage globale extraite, ex: '2 x 23kg'), et pnr (le code de réservation ou dossier PNR s'il existe dans le texte, ex: 'ABC12D').`
                        }
                    ]
                })
            });

            if (!response.ok) {
                const errText = await response.text();
                console.error("OpenRouter API Error details:", errText);
                throw new Error("Erreur de l'API OpenRouter");
            }

            const jsonRes = await response.json();

            // Check for OpenRouter error payload
            if (jsonRes.error) {
                console.error("OpenRouter API returned error payload:", jsonRes.error);
                return { error: `Erreur API OpenRouter : ${jsonRes.error.message || "Problème d'allocation ou crédit"}` };
            }

            const textResponse = jsonRes.choices?.[0]?.message?.content;
            if (textResponse) {
                const parsedData = safeParseJSON(textResponse);
                
                let flightSegments = [];
                if (parsedData.segments && Array.isArray(parsedData.segments)) {
                    flightSegments = parsedData.segments;
                } else if (parsedData.flight_number || parsedData.airline) {
                    flightSegments = [parsedData];
                }
                
                const firstSeg = flightSegments[0] || {};

                return {
                    success: true,
                    data: {
                        flight_number: firstSeg.flight_number || parsedData.flight_number || "",
                        airline: firstSeg.airline || parsedData.airline || "",
                        departure_airport: firstSeg.departure_airport || parsedData.departure_airport || "",
                        arrival_airport: firstSeg.arrival_airport || parsedData.arrival_airport || "",
                        departure_time: firstSeg.departure_time || parsedData.departure_time || "",
                        arrival_time: firstSeg.arrival_time || parsedData.arrival_time || "",
                        baggage_policy: parsedData.baggage_policy || "",
                        pnr: parsedData.pnr || "",
                        segments: flightSegments.map((s: any) => ({
                            flight_number: s.flight_number || "",
                            airline: s.airline || "",
                            departure_airport: s.departure_airport || "",
                            arrival_airport: s.arrival_airport || "",
                            departure_time: s.departure_time || "",
                            arrival_time: s.arrival_time || ""
                        }))
                    }
                };
            }
        } catch (e: any) {
            console.error("Failed to parse ticket text using OpenRouter API", e);
            return { error: `Impossible d'analyser le texte avec l'IA : ${e.message || "Erreur de format"}` };
        }
    }
    return { error: "Clé d'API OpenRouter manquante." };
}

export async function generateDriverShareLink(groupId: string) {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) return { error: "Non autorisé" };

    // Generate random 6-digit PIN
    const passcode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
    const payload = {
        groupId,
        expiresAt,
        passcodeHash: hashPIN(passcode)
    };

    const token = encryptToken(payload);
    const link = `/shared/transfer/${encodeURIComponent(token)}`;
    return { success: true, link, passcode };
}

export async function getDriverDashboardData(token: string, enteredPasscode?: string) {
    const payload = decryptToken(token);
    if (!payload || !payload.groupId || !payload.expiresAt || !payload.passcodeHash) {
        return { error: "Lien invalide ou expiré" };
    }

    if (Date.now() > payload.expiresAt) {
        return { error: "Ce lien a expiré" };
    }

    if (!enteredPasscode) {
        return { error: "AUTH_REQUIRED" };
    }

    const inputHash = hashPIN(enteredPasscode);
    const expectedHash = payload.passcodeHash;
    const isMatched = expectedHash.length === 16 
        ? inputHash.startsWith(expectedHash) 
        : inputHash === expectedHash;

    if (!isMatched) {
        return { error: "INVALID_PIN" };
    }

    const supabase = createAdminClient();
    try {
        const { data: group, error: groupError } = await supabase
            .from('groups')
            .select('*')
            .eq('id', payload.groupId)
            .single();

        if (groupError || !group) {
            return { error: "Groupe introuvable" };
        }

        const { data: groupStays } = await supabase
            .from('group_hotel_stays')
            .select(`
                *,
                hotels (*)
            `)
            .eq('group_id', payload.groupId);

        const { data: groupLogistics } = await supabase
            .from('group_logistics')
            .select('flight_departure_id, flight_return_id')
            .eq('group_id', payload.groupId)
            .maybeSingle();

        let outboundFlight = null;
        let returnFlight = null;

        if (groupLogistics) {
            if (groupLogistics.flight_departure_id) {
                const { data: dep } = await supabase
                    .from('flights')
                    .select('*, flight_segments(*)')
                    .eq('id', groupLogistics.flight_departure_id)
                    .single();
                outboundFlight = dep;
            }
            if (groupLogistics.flight_return_id) {
                const { data: ret } = await supabase
                    .from('flights')
                    .select('*, flight_segments(*)')
                    .eq('id', groupLogistics.flight_return_id)
                    .single();
                returnFlight = ret;
            }
        }

        const { data: pilgrimsList, error: pError } = await supabase
            .from('profiles')
            .select(`
                id,
                full_name,
                family_name,
                gender,
                visa_status,
                visa_url,
                pilgrims!pilgrims_id_fkey!inner(
                    id,
                    group_id,
                    individual_flight_info,
                    land_transfers
                )
            `)
            .eq('pilgrims.group_id', payload.groupId);

        if (pError) throw pError;

        const pilgrimIds = (pilgrimsList || []).map((p: any) => p.id);
        
        // 1. Fetch room assignments for these pilgrims
        let assignments: any[] = [];
        if (pilgrimIds.length > 0) {
            const { data: assignData } = await supabase
                .from('room_assignments')
                .select(`
                    pilgrim_id,
                    rooms (
                        room_number,
                        hotels (
                            name,
                            city
                        )
                    )
                `)
                .in('pilgrim_id', pilgrimIds);
            if (assignData) assignments = assignData;
        }

        const roomingMap: Record<string, { makkah: string, madinah: string }> = {};
        assignments.forEach((item: any) => {
            const pId = item.pilgrim_id;
            const room = item.rooms as any;
            if (!room) return;
            const hotel = room.hotels as any;
            if (!hotel) return;

            if (!roomingMap[pId]) {
                roomingMap[pId] = { makkah: '', madinah: '' };
            }

            const city = (hotel.city || '').toUpperCase();
            if (city === 'MAKKAH') {
                roomingMap[pId].makkah = `${hotel.name}${room.room_number ? ` (Ch. ${room.room_number})` : ''}`;
            } else if (city === 'MADINAH') {
                roomingMap[pId].madinah = `${hotel.name}${room.room_number ? ` (Ch. ${room.room_number})` : ''}`;
            }
        });

        // 2. Fetch individual hotels fallback
        let pilgrimsHotels: any[] = [];
        if (pilgrimIds.length > 0) {
            const { data: pList } = await supabase
                .from('pilgrims')
                .select('id, individual_hotel_info')
                .in('id', pilgrimIds);
            if (pList) pilgrimsHotels = pList;
        }

        const { data: hotelsList } = await supabase
            .from('hotels')
            .select('id, name, city');

        const hotelNamesMap: Record<string, { name: string, city: string }> = {};
        (hotelsList || []).forEach(h => {
            hotelNamesMap[h.id] = { name: h.name || '', city: h.city || '' };
        });

        const pilgrimFallbackHotels: Record<string, { makkah: string, madinah: string }> = {};
        pilgrimsHotels.forEach((p: any) => {
            const info = p.individual_hotel_info;
            if (!info) return;
            const pId = p.id;
            pilgrimFallbackHotels[pId] = { makkah: '', madinah: '' };

            if (info.makkah_hotel_id) {
                const h = hotelNamesMap[info.makkah_hotel_id];
                if (h) pilgrimFallbackHotels[pId].makkah = h.name;
            }
            if (info.madinah_hotel_id) {
                const h = hotelNamesMap[info.madinah_hotel_id];
                if (h) pilgrimFallbackHotels[pId].madinah = h.name;
            }
        });

        const uniqueFlights: Record<string, {
            flight_number: string;
            airline: string;
            departure_airport: string;
            arrival_airport: string;
            departure_time: string;
            arrival_time: string;
            type: string;
        }> = {};

        const mappedPilgrims = await Promise.all((pilgrimsList || []).map(async (p: any) => {
            let signedVisaUrl = null;
            if (p.visa_url && p.visa_status === 'APPROVED') {
                try {
                    const { data: signedData } = await supabase.storage
                        .from('pelerin-documents')
                        .createSignedUrl(p.visa_url, 3600);
                    if (signedData) signedVisaUrl = signedData.signedUrl;
                } catch (err) {
                    console.error("Error signing visa URL for driver:", err);
                }
            }

            let signedPassportUrl = null;
            if (!signedVisaUrl) {
                const { data: passportDoc } = await supabase
                    .from('user_documents')
                    .select('storage_path')
                    .eq('user_id', p.id)
                    .eq('type', 'PASSPORT')
                    .maybeSingle();

                if (passportDoc?.storage_path) {
                    try {
                        const { data: signedData } = await supabase.storage
                            .from('pelerin-documents')
                            .createSignedUrl(passportDoc.storage_path, 3600);
                        if (signedData) signedPassportUrl = signedData.signedUrl;
                    } catch (err) {
                        console.error("Error signing passport URL for driver:", err);
                    }
                }
            }

            const rInfo = roomingMap[p.id] || { makkah: '', madinah: '' };
            const fallback = pilgrimFallbackHotels[p.id] || { makkah: '', madinah: '' };

            const pilgrimObj = p.pilgrims;
            let arrivalFlightStr = 'N/A';
            let arrivalTimeStr = 'N/A';
            let arrivalAirportStr = 'N/A';
            let airlineStr = 'N/A';

            if (pilgrimObj) {
                const lt = pilgrimObj.land_transfers || {};
                if (lt.arrival_flight) {
                    arrivalFlightStr = lt.arrival_flight;
                    arrivalTimeStr = lt.arrival_time ? new Date(lt.arrival_time).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A';
                    arrivalAirportStr = lt.arrival_airport || 'N/A';
                    
                    const fKey = `${lt.arrival_flight}-${lt.arrival_time}`;
                    if (!uniqueFlights[fKey]) {
                        uniqueFlights[fKey] = {
                            flight_number: lt.arrival_flight,
                            airline: '',
                            departure_airport: '',
                            arrival_airport: lt.arrival_airport || '',
                            departure_time: '',
                            arrival_time: lt.arrival_time,
                            type: 'ARRIVÉE'
                        };
                    }
                } else {
                    const flights = pilgrimObj.individual_flight_info?.flights || [];
                    const arrSegment = flights.find((s: any) => ['JED', 'MED'].includes(s.arrival_airport?.toUpperCase()));
                    if (arrSegment) {
                        arrivalFlightStr = arrSegment.flight_number || 'N/A';
                        airlineStr = arrSegment.airline || 'N/A';
                        arrivalAirportStr = arrSegment.arrival_airport || 'N/A';
                        arrivalTimeStr = arrSegment.arrival_time ? new Date(arrSegment.arrival_time).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A';
                        
                        const fKey = `${arrSegment.flight_number}-${arrSegment.departure_time}`;
                        if (!uniqueFlights[fKey]) {
                            uniqueFlights[fKey] = {
                                flight_number: arrSegment.flight_number || '',
                                airline: arrSegment.airline || '',
                                departure_airport: arrSegment.departure_airport || '',
                                arrival_airport: arrSegment.arrival_airport || '',
                                departure_time: arrSegment.departure_time || '',
                                arrival_time: arrSegment.arrival_time || '',
                                type: 'ARRIVÉE'
                            };
                        }
                    } else if (outboundFlight && outboundFlight.flight_segments && outboundFlight.flight_segments.length > 0) {
                        const s = outboundFlight.flight_segments[0];
                        arrivalFlightStr = s.flight_number || 'N/A';
                        airlineStr = s.airline || 'N/A';
                        arrivalAirportStr = s.arrival_airport || 'N/A';
                        arrivalTimeStr = s.arrival_time ? new Date(s.arrival_time).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'N/A';
                        
                        const fKey = `${s.flight_number}-${s.departure_time}`;
                        if (!uniqueFlights[fKey]) {
                            uniqueFlights[fKey] = {
                                flight_number: s.flight_number || '',
                                airline: s.airline || '',
                                departure_airport: s.departure_airport || '',
                                arrival_airport: s.arrival_airport || '',
                                departure_time: s.departure_time || '',
                                arrival_time: s.arrival_time || '',
                                type: 'ARRIVÉE'
                            };
                        }
                    }
                }
            }

            return {
                id: p.id,
                name: p.full_name,
                gender: p.gender,
                visaStatus: p.visa_status,
                visaUrl: signedVisaUrl,
                passportUrl: signedPassportUrl,
                makkahHotel: rInfo.makkah || fallback.makkah || 'N/A',
                madinahHotel: rInfo.madinah || fallback.madinah || 'N/A',
                arrivalFlight: arrivalFlightStr,
                arrivalAirport: arrivalAirportStr,
                arrivalTime: arrivalTimeStr,
                airline: airlineStr
            };
        }));

        mappedPilgrims.sort((a: any, b: any) => {
            const flightA = a.arrivalFlight || '';
            const flightB = b.arrivalFlight || '';
            if (flightA === 'N/A' && flightB !== 'N/A') return 1;
            if (flightB === 'N/A' && flightA !== 'N/A') return -1;
            return flightA.localeCompare(flightB);
        });

        (pilgrimsList || []).forEach((p: any) => {
            const pilgrimObj = p.pilgrims;
            if (pilgrimObj) {
                const flights = pilgrimObj.individual_flight_info?.flights || [];
                const retSegment = flights.find((s: any) => !['JED', 'MED'].includes(s.arrival_airport?.toUpperCase()) && ['JED', 'MED'].includes(s.departure_airport?.toUpperCase()));
                if (retSegment) {
                    const fKey = `${retSegment.flight_number}-${retSegment.departure_time}`;
                    if (!uniqueFlights[fKey]) {
                        uniqueFlights[fKey] = {
                            flight_number: retSegment.flight_number || '',
                            airline: retSegment.airline || '',
                            departure_airport: retSegment.departure_airport || '',
                            arrival_airport: retSegment.arrival_airport || '',
                            departure_time: retSegment.departure_time || '',
                            arrival_time: retSegment.arrival_time || '',
                            type: 'RETOUR'
                        };
                    }
                }
            }
        });

        if (returnFlight && returnFlight.flight_segments) {
            returnFlight.flight_segments.forEach((s: any) => {
                const fKey = `${s.flight_number}-${s.departure_time}`;
                if (!uniqueFlights[fKey]) {
                    uniqueFlights[fKey] = {
                        flight_number: s.flight_number || '',
                        airline: s.airline || '',
                        departure_airport: s.departure_airport || '',
                        arrival_airport: s.arrival_airport || '',
                        departure_time: s.departure_time || '',
                        arrival_time: s.arrival_time || '',
                        type: 'RETOUR'
                    };
                }
            });
        }

        return {
            success: true,
            groupName: group.name,
            departureDate: group.departure_date,
            stays: groupStays || [],
            outboundFlight,
            returnFlight,
            pilgrims: mappedPilgrims,
            flights: Object.values(uniqueFlights)
        };

    } catch (e: any) {
        console.error("Error fetching driver dashboard data:", e);
        return { error: "Erreur lors du chargement des données." };
    }
}

export async function getPublicActiveGroups() {
    try {
        const supabase = createClient();
        const { data: groups, error } = await supabase
            .from('groups')
            .select('id, name, departure_date, price, status, flyer_path, flight_type, formula_type, is_featured')
            .in('status', ['En préparation', 'Complet'])
            .order('departure_date', { ascending: true });

        if (error) throw error;
        if (!groups || groups.length === 0) return { success: true, groups: [] };

        const groupIds = groups.map(g => g.id);

        const { data: staysData } = await supabase
            .from('group_hotel_stays')
            .select('group_id, hotel_id, hotels (id, name, city, stars, distance_from_haram)')
            .in('group_id', groupIds);

        const staysByGroup = new Map<string, any[]>();
        (staysData || []).forEach((s: any) => {
            if (!staysByGroup.has(s.group_id)) {
                staysByGroup.set(s.group_id, []);
            }
            staysByGroup.get(s.group_id)!.push(s);
        });

        const mappedGroups = groups.map((g: any) => {
            const stays = staysByGroup.get(g.id) || [];
            const makkahStay = stays.find((s: any) => {
                const h: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                return h?.city?.toUpperCase() === 'MAKKAH';
            });
            const madinahStay = stays.find((s: any) => {
                const h: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                return h?.city?.toUpperCase() === 'MADINAH';
            });
            const makkahH: any = Array.isArray(makkahStay?.hotels) ? makkahStay?.hotels[0] : makkahStay?.hotels;
            const madinahH: any = Array.isArray(madinahStay?.hotels) ? madinahStay?.hotels[0] : madinahStay?.hotels;
            const makkahHotel = makkahH?.name || null;
            const madinahHotel = madinahH?.name || null;
            const hotelNames = stays.map((s: any) => {
                const h: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                return h?.name;
            }).filter(Boolean);

            let hotelsLabel = '';
            if (makkahHotel && madinahHotel) {
                const shortMakkah = makkahHotel.replace(/ by Millennium/i, '').replace(/ Hotel/i, '');
                const shortMadinah = madinahHotel.replace(/ Hotel/i, '');
                hotelsLabel = `${shortMakkah} & ${shortMadinah}`;
            } else if (hotelNames.length > 0) {
                hotelsLabel = hotelNames.join(' & ');
            }

            return {
                ...g,
                makkah_hotel: makkahHotel,
                madinah_hotel: madinahHotel,
                hotels_label: hotelsLabel,
                hotels: hotelNames
            };
        });

        return { success: true, groups: mappedGroups };
    } catch (e: any) {
        if (e?.message?.includes('Configuration Supabase manquante')) {
            return { success: true, groups: [] };
        }
        console.error("Error fetching public active groups:", e);
        return { error: "Erreur lors du chargement des groupes", groups: [] };
    }
}

/**
 * Bascule le statut mis en avant d'un groupe pour la landing page (Action 1-clic)
 */
export async function toggleGroupFeaturedAction(groupId: string, isFeatured: boolean) {
    try {
        const isAdmin = await isAdminAuthenticated();
        if (!isAdmin) {
            return { error: "Non autorisé" };
        }

        const supabase = createAdminClient();

        const { error } = await supabase
            .from('groups')
            .update({ is_featured: isFeatured })
            .eq('id', groupId);

        if (error) throw error;

        revalidatePath('/');
        revalidatePath('/backoffice/groups');
        revalidatePath('/depart');

        return { success: true, isFeatured };
    } catch (e: any) {
        console.error("Error toggling group featured status:", e);
        return { error: e.message || "Erreur lors de la mise en avant du groupe" };
    }
}

/**
 * Récupère la liste de toutes les formules actuellement en vedette pour le carrousel
 */
export async function getFeaturedGroupsAction() {
    try {
        const supabase = createClient();
        const { data: groups, error } = await supabase
            .from('groups')
            .select('id, name, departure_date, price, status, flyer_path, flight_type, formula_type, is_featured')
            .eq('is_featured', true)
            .in('status', ['En préparation', 'Complet'])
            .order('departure_date', { ascending: true });

        if (error) throw error;
        if (!groups || groups.length === 0) return { success: true, groups: [] };

        const groupIds = groups.map(g => g.id);
        const { data: staysData } = await supabase
            .from('group_hotel_stays')
            .select('group_id, hotel_id, hotels (id, name, city, stars, distance_from_haram)')
            .in('group_id', groupIds);

        const staysByGroup = new Map<string, any[]>();
        (staysData || []).forEach((s: any) => {
            if (!staysByGroup.has(s.group_id)) {
                staysByGroup.set(s.group_id, []);
            }
            staysByGroup.get(s.group_id)!.push(s);
        });

        const mapped = groups.map((g: any) => {
            const hotelStays = staysByGroup.get(g.id) || [];
            const makkahStay = hotelStays.find((s: any) => {
                const h: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                return h?.city?.toUpperCase() === 'MAKKAH';
            });
            const madinahStay = hotelStays.find((s: any) => {
                const h: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                return h?.city?.toUpperCase() === 'MADINAH';
            });
            const makkahH: any = Array.isArray(makkahStay?.hotels) ? makkahStay?.hotels[0] : makkahStay?.hotels;
            const madinahH: any = Array.isArray(madinahStay?.hotels) ? madinahStay?.hotels[0] : madinahStay?.hotels;
            const makkahHotel = makkahH?.name || null;
            const madinahHotel = madinahH?.name || null;
            const hotelNames = hotelStays.map((s: any) => {
                const h: any = Array.isArray(s.hotels) ? s.hotels[0] : s.hotels;
                return h?.name;
            }).filter(Boolean);

            let hotelsLabel = '';
            if (makkahHotel && madinahHotel) {
                const shortMakkah = makkahHotel.replace(/ by Millennium/i, '').replace(/ Hotel/i, '');
                const shortMadinah = madinahHotel.replace(/ Hotel/i, '');
                hotelsLabel = `${shortMakkah} & ${shortMadinah}`;
            } else if (hotelNames.length > 0) {
                hotelsLabel = hotelNames.join(' & ');
            }

            return {
                ...g,
                makkah_hotel: makkahHotel,
                madinah_hotel: madinahHotel,
                hotels_label: hotelsLabel,
                hotels: hotelNames
            };
        });

        return { success: true, groups: mapped };
    } catch (e: any) {
        if (e?.message?.includes('Configuration Supabase manquante')) {
            return { success: true, groups: [] };
        }
        console.error("Error fetching featured groups:", e);
        return { error: "Erreur lors de la récupération des groupes vedettes", groups: [] };
    }
}

/**
 * Récupère le premier groupe actuellement en vedette pour la landing page avec ses hôtels associés
 */
export async function getFeaturedGroupAction() {
    try {
        const res = await getFeaturedGroupsAction();
        if (!res.success || !res.groups || res.groups.length === 0) {
            return { success: true, group: null };
        }
        return { success: true, group: res.groups[0] };
    } catch (e: any) {
        console.error("Error fetching featured group:", e);
        return { error: "Erreur lors de la récupération du groupe vedette", group: null };
    }
}

/**
 * Type contrat d'exportation d'un dossier pèlerin
 */
export interface PilgrimExportRecord {
    id: string;
    full_name: string;
    first_name: string;
    family_name: string;
    gender: 'Homme' | 'Femme' | 'Non renseigné';
    email: string;
    phone: string;
    address: string;
    postal_code: string;
    city: string;
    group_id: string | null;
    group_name: string;
    group_status: string;
    departure_date: string;
    return_date: string;
    departure_airport: string;
    is_family_head: boolean;
    family_role: 'Chef de famille' | 'Accompagnateur / Membre rattaché' | 'Individuel (sans famille)';
    family_head_name: string;
    family_members: string[];
    family_size: number;
    requested_room_type: string;
    has_breakfast: boolean;
    package_price: number;
    invoice_number: string;
    visa_status: string;
    checkin_done: boolean;
    created_at: string;
}

/**
 * Action serveur d'exportation universelle de l'ensemble des pèlerins
 * Réservée aux administrateurs pour traitement IA / LLM ou tableur Excel / CSV
 */
export async function exportAllPilgrimsDataAction(): Promise<{
    success: boolean;
    error?: string;
    export_timestamp?: string;
    total_count?: number;
    pilgrims?: PilgrimExportRecord[];
}> {
    const isAdmin = await isAdminAuthenticated();
    if (!isAdmin) {
        return { success: false, error: "Non autorisé. Accès réservé aux administrateurs." };
    }

    const supabase = createAdminClient();
    try {
        // 1. Récupération de tous les profils pèlerins avec détails
        const { data: rawProfiles, error: profilesError } = await supabase
            .from('profiles')
            .select(`
                *,
                pilgrims!pilgrims_id_fkey(
                    id,
                    group_id,
                    individual_flight_info,
                    individual_hotel_info,
                    land_transfers,
                    package_price,
                    family_head_id,
                    requested_room_type,
                    has_breakfast
                )
            `)
            .eq('role', 'PILGRIM');

        if (profilesError) {
            console.error("Error fetching profiles for export:", profilesError);
            return { success: false, error: "Erreur lors de la récupération des profils pèlerins." };
        }

        // 2. Récupération des groupes pour les dates et aéroports
        const { data: groupsData } = await supabase
            .from('groups')
            .select('id, name, departure_date, status, price, flight_type, formula_type');

        const groupsMap = new Map<string, any>();
        if (groupsData) {
            for (const g of groupsData) {
                groupsMap.set(g.id, g);
            }
        }

        // 3. Récupération des liaisons logistiques de groupes (vols aller / retour)
        const { data: logisticsData } = await supabase
            .from('group_logistics')
            .select('group_id, flight_departure_id, flight_return_id');

        const flightIdsToFetch = new Set<string>();
        const groupLogisticsMap = new Map<string, any>();
        if (logisticsData) {
            for (const log of logisticsData) {
                groupLogisticsMap.set(log.group_id, log);
                if (log.flight_departure_id) flightIdsToFetch.add(log.flight_departure_id);
                if (log.flight_return_id) flightIdsToFetch.add(log.flight_return_id);
            }
        }

        // 4. Récupération des vols associés
        const flightsMap = new Map<string, any>();
        if (flightIdsToFetch.size > 0) {
            const { data: flightsData } = await supabase
                .from('flights')
                .select('id, flight_segments(departure_airport, arrival_airport, departure_time, arrival_time, flight_number, airline, sequence_order)')
                .in('id', Array.from(flightIdsToFetch));

            if (flightsData) {
                for (const fl of flightsData as any[]) {
                    const segs = Array.isArray(fl.flight_segments)
                        ? [...fl.flight_segments].sort((a: any, b: any) => (a.sequence_order ?? 0) - (b.sequence_order ?? 0))
                        : [];
                    const firstSeg = segs[0] || {};
                    flightsMap.set(fl.id, {
                        id: fl.id,
                        departure_airport: firstSeg.departure_airport || '',
                        arrival_airport: firstSeg.arrival_airport || '',
                        departure_time: firstSeg.departure_time || '',
                        arrival_time: firstSeg.arrival_time || '',
                        flight_number: firstSeg.flight_number || '',
                        airline: firstSeg.airline || '',
                        flight_segments: segs
                    });
                }
            }
        }

        // 5. Première passe : indexer les pèlerins et construire les grappes familiales
        interface TempPilgrim {
            profile: any;
            detail: any;
            fullName: string;
            familyHeadId: string | null;
        }

        const tempPilgrims: TempPilgrim[] = (rawProfiles || []).map((p: any) => {
            const detail = Array.isArray(p.pilgrims) ? p.pilgrims[0] : p.pilgrims;
            const fullName = p.full_name?.trim() || `${p.first_name || ''} ${p.family_name || ''}`.trim() || 'Pèlerin Inconnu';
            return {
                profile: p,
                detail: detail || {},
                fullName,
                familyHeadId: detail?.family_head_id || null
            };
        });

        // Map des noms par ID
        const pilgrimNamesById = new Map<string, string>();
        for (const tp of tempPilgrims) {
            pilgrimNamesById.set(tp.profile.id, tp.fullName);
        }

        // Regroupement par famille : racine = familyHeadId si présent, sinon id propre
        const familyClusters = new Map<string, TempPilgrim[]>();
        for (const tp of tempPilgrims) {
            const clusterRoot = tp.familyHeadId || tp.profile.id;
            const existing = familyClusters.get(clusterRoot) || [];
            existing.push(tp);
            familyClusters.set(clusterRoot, existing);
        }

        // 6. Deuxième passe : construction des enregistrements exportables normalisés
        const exportRecords: PilgrimExportRecord[] = tempPilgrims.map((tp) => {
            const p = tp.profile;
            const d = tp.detail;
            const groupId = d.group_id || null;
            const group = groupId ? groupsMap.get(groupId) : null;
            const groupLogistics = groupId ? groupLogisticsMap.get(groupId) : null;

            // Détermination des vols aller et retour
            const depFlight = groupLogistics?.flight_departure_id ? flightsMap.get(groupLogistics.flight_departure_id) : null;
            const retFlight = groupLogistics?.flight_return_id ? flightsMap.get(groupLogistics.flight_return_id) : null;

            // Dates et aéroports
            let departureDate = group?.departure_date || '';
            let returnDate = '';
            let departureAirport = depFlight?.departure_airport || '';

            if (depFlight?.departure_time) {
                if (!departureDate) {
                    departureDate = depFlight.departure_time.split('T')[0] || depFlight.departure_time;
                }
            }
            if (retFlight?.departure_time) {
                returnDate = retFlight.departure_time.split('T')[0] || retFlight.departure_time;
            }

            // Fallback si vols individuels personnalisés
            if (d.individual_flight_info) {
                try {
                    const indFlights = typeof d.individual_flight_info === 'string' 
                        ? JSON.parse(d.individual_flight_info) 
                        : d.individual_flight_info;
                    if (Array.isArray(indFlights) && indFlights.length > 0) {
                        const firstFlight = indFlights[0];
                        if (firstFlight.departure_time && !departureDate) {
                            departureDate = firstFlight.departure_time.split('T')[0] || firstFlight.departure_time;
                        }
                        if (firstFlight.departure_airport && !departureAirport) {
                            departureAirport = firstFlight.departure_airport;
                        }
                        const lastFlight = indFlights[indFlights.length - 1];
                        if (lastFlight.arrival_time && !returnDate) {
                            returnDate = lastFlight.arrival_time.split('T')[0] || lastFlight.arrival_time;
                        }
                    }
                } catch {
                    // Ignorer erreur de parsing du JSON individuel
                }
            }

            // Résolution des liens familiaux
            const clusterRoot = tp.familyHeadId || p.id;
            const cluster = familyClusters.get(clusterRoot) || [tp];
            const familyHeadName = pilgrimNamesById.get(clusterRoot) || tp.fullName;
            const familyMembersNames = cluster.map(m => m.fullName);
            const familySize = cluster.length;

            const isHead = !tp.familyHeadId && familySize > 1;
            let familyRole: 'Chef de famille' | 'Accompagnateur / Membre rattaché' | 'Individuel (sans famille)' = 'Individuel (sans famille)';
            if (isHead) {
                familyRole = 'Chef de famille';
            } else if (tp.familyHeadId) {
                familyRole = 'Accompagnateur / Membre rattaché';
            } else if (familySize > 1) {
                familyRole = 'Chef de famille';
            }

            // Normalisation du genre
            let normalizedGender: 'Homme' | 'Femme' | 'Non renseigné' = 'Non renseigné';
            if (p.gender === 'M' || p.gender === 'HOMME') normalizedGender = 'Homme';
            else if (p.gender === 'F' || p.gender === 'FEMME') normalizedGender = 'Femme';

            return {
                id: p.id,
                full_name: tp.fullName,
                first_name: p.first_name || p.full_name?.split(' ')[0] || '',
                family_name: p.family_name || p.full_name?.split(' ').slice(1).join(' ') || '',
                gender: normalizedGender,
                email: p.email || '',
                phone: p.phone || '',
                address: p.address || '',
                postal_code: p.postal_code || '',
                city: p.city || '',
                group_id: groupId,
                group_name: group?.name || 'Non assigné',
                group_status: group?.status || 'Aucun statut',
                departure_date: departureDate || 'Non fixée',
                return_date: returnDate || 'Non fixée',
                departure_airport: departureAirport || 'Non renseigné',
                is_family_head: isHead,
                family_role: familyRole,
                family_head_name: familyHeadName,
                family_members: familyMembersNames,
                family_size: familySize,
                requested_room_type: d.requested_room_type || 'DOUBLE',
                has_breakfast: !!d.has_breakfast,
                package_price: d.package_price !== null && d.package_price !== undefined ? Number(d.package_price) : 2500,
                invoice_number: p.invoice_number || '',
                visa_status: p.visa_status || 'PENDING',
                checkin_done: !!p.checkin_done,
                created_at: p.created_at || ''
            };
        });

        return {
            success: true,
            export_timestamp: new Date().toISOString(),
            total_count: exportRecords.length,
            pilgrims: exportRecords
        };
    } catch (e: any) {
        console.error("Error in exportAllPilgrimsDataAction:", e);
        return { success: false, error: e.message || "Erreur interne lors de l'exportation des données." };
    }
}

