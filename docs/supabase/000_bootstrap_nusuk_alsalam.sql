-- ==============================================================================
-- NUSUK ALSALAM — SCRIPT BOOTSTRAP SUPABASE COMPLET & IDEMPOTENT (22 TABLES)
-- Postgres 17 · Supabase RLS durci (TO role, select auth.uid(), search_path='')
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE,
    full_name TEXT,
    first_name TEXT,
    family_name TEXT,
    gender VARCHAR(1) CHECK (gender IN ('M', 'F')),
    phone TEXT,
    address TEXT,
    postal_code TEXT,
    city TEXT,
    invoice_number TEXT,
    role VARCHAR(20) NOT NULL DEFAULT 'PILGRIM' CHECK (role IN ('PILGRIM', 'AGENCY_ADMIN', 'SUPER_ADMIN', 'ADMIN', 'AGENCY')),
    visa_status VARCHAR(30) DEFAULT 'PENDING',
    visa_url TEXT,
    checkin_done BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

DROP TRIGGER IF EXISTS on_profile_update ON public.profiles;
CREATE TRIGGER on_profile_update
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 2. AGENCY_SETTINGS
CREATE TABLE IF NOT EXISTS public.agency_settings (
    agency_id UUID PRIMARY KEY,
    pricing_mode VARCHAR(20) DEFAULT 'PER_PERSON' CHECK (pricing_mode IN ('PER_PERSON', 'PER_ROOM')),
    currency VARCHAR(3) DEFAULT 'EUR',
    onboarding_passcode TEXT DEFAULT 'NUSUK2026',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 3. GROUPS
CREATE TABLE IF NOT EXISTS public.groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agency_id UUID,
    name TEXT NOT NULL,
    departure_date DATE,
    status VARCHAR(40) DEFAULT 'En préparation',
    flyer_path TEXT,
    price DECIMAL(10, 2),
    flight_type VARCHAR(30) DEFAULT 'DIRECT',
    formula_type VARCHAR(40) DEFAULT 'CLASSIQUE',
    is_featured BOOLEAN DEFAULT FALSE,
    is_api_success BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 4. PILGRIMS
CREATE TABLE IF NOT EXISTS public.pilgrims (
    id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    individual_flight_info JSONB,
    individual_hotel_info JSONB,
    land_transfers JSONB,
    package_price DECIMAL(10, 2),
    family_head_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    requested_room_type VARCHAR(20) DEFAULT 'DOUBLE',
    has_breakfast BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 5. FLIGHTS & FLIGHT_SEGMENTS
CREATE TABLE IF NOT EXISTS public.flights (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agency_id UUID NOT NULL,
    type VARCHAR(10) NOT NULL CHECK (type IN ('ALLER', 'RETOUR')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.flight_segments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flight_id UUID NOT NULL REFERENCES public.flights(id) ON DELETE CASCADE,
    flight_number VARCHAR(20) NOT NULL,
    airline VARCHAR(100) NOT NULL,
    departure_airport CHAR(3) NOT NULL,
    arrival_airport CHAR(3) NOT NULL,
    departure_time TIMESTAMP WITH TIME ZONE NOT NULL,
    arrival_time TIMESTAMP WITH TIME ZONE NOT NULL,
    sequence_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 6. HOTELS & ROOMS
CREATE TABLE IF NOT EXISTS public.hotels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agency_id UUID NOT NULL,
    name TEXT NOT NULL,
    city VARCHAR(50) NOT NULL CHECK (city IN ('MAKKAH', 'MADINAH', 'JEDDAH')),
    stars INTEGER CHECK (stars BETWEEN 1 AND 5),
    address TEXT,
    distance_from_haram INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hotel_id UUID NOT NULL REFERENCES public.hotels(id) ON DELETE CASCADE,
    room_number TEXT,
    type VARCHAR(20) NOT NULL CHECK (type IN ('SINGLE', 'DOUBLE', 'TRIPLE', 'QUADRUPLE', 'QUINTUPLE', 'SUITE')),
    capacity INTEGER NOT NULL,
    has_breakfast BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 7. GROUP_LOGISTICS & GROUP_HOTEL_STAYS
CREATE TABLE IF NOT EXISTS public.group_logistics (
    group_id UUID PRIMARY KEY REFERENCES public.groups(id) ON DELETE CASCADE,
    flight_departure_id UUID REFERENCES public.flights(id) ON DELETE SET NULL,
    flight_return_id UUID REFERENCES public.flights(id) ON DELETE SET NULL,
    custom_planning JSONB DEFAULT '{}'::jsonb,
    meeting_point TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.group_hotel_stays (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    hotel_id UUID NOT NULL REFERENCES public.hotels(id) ON DELETE CASCADE,
    check_in TIMESTAMP WITH TIME ZONE NOT NULL,
    check_out TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 8. ROOM_ASSIGNMENTS
CREATE TABLE IF NOT EXISTS public.room_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID REFERENCES public.rooms(id) ON DELETE CASCADE,
    hotel_stay_id UUID REFERENCES public.group_hotel_stays(id) ON DELETE CASCADE,
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    pilgrim_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    room_number VARCHAR(20),
    room_index INTEGER DEFAULT 0,
    room_type VARCHAR(20),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 9. GROUP_ACTIVITIES
CREATE TABLE IF NOT EXISTS public.group_activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    day_number INTEGER NOT NULL,
    activity_time TIME NOT NULL,
    title VARCHAR(255) NOT NULL,
    location VARCHAR(255),
    activity_type VARCHAR(20) CHECK (activity_type IN ('RITUEL', 'ZIYARAT', 'TRANSPORT', 'REPAS', 'REPOS')),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 10. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agency_id UUID,
    group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,
    pilgrim_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    type VARCHAR(20) CHECK (type IN ('INFO', 'URGENT', 'LOGISTICS', 'RITUAL')),
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 11. PAYMENTS
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agency_id UUID,
    pilgrim_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount DECIMAL(12, 2) NOT NULL,
    currency CHAR(3) DEFAULT 'EUR',
    method VARCHAR(20) CHECK (method IN ('CASH', 'TRANSFER', 'CARD', 'CHECK')),
    status VARCHAR(20) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'REFUNDED', 'FAILED')),
    reference VARCHAR(100),
    proof_path TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 12. ASSISTANCE_REQUESTS
CREATE TABLE IF NOT EXISTS public.assistance_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agency_id UUID,
    pilgrim_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category VARCHAR(50) CHECK (category IN ('SANTE', 'BAGAGES', 'GROUPE_PERDU', 'LOGEMENT', 'AUTRE')),
    priority VARCHAR(10) DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL', 'URGENT', 'CRITIQUE')),
    message TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 13. USER_DOCUMENTS
CREATE TABLE IF NOT EXISTS public.user_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN ('PASSPORT', 'PHOTO', 'RESIDENCE_PERMIT', 'VISA', 'TICKET', 'OTHER')),
    storage_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL CHECK (file_size <= 5242880),
    content_type TEXT NOT NULL,
    verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

DROP TRIGGER IF EXISTS handle_user_documents_updated_at ON public.user_documents;
CREATE TRIGGER handle_user_documents_updated_at
    BEFORE UPDATE ON public.user_documents
    FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- 14. RITUAL_PROGRESS
CREATE TABLE IF NOT EXISTS public.ritual_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    ritual_id VARCHAR(50),
    ritual_step VARCHAR(50),
    completed_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    UNIQUE(user_id, ritual_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ritual_progress_user_step
    ON public.ritual_progress(user_id, ritual_step)
    WHERE ritual_step IS NOT NULL;

-- 15. DEPARTURE_REQUESTS
CREATE TABLE IF NOT EXISTS public.departure_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pilgrim_id UUID NOT NULL,
    month VARCHAR(50) NOT NULL,
    during_holidays BOOLEAN,
    num_people INTEGER NOT NULL DEFAULT 1 CHECK (num_people >= 1),
    already_travelled BOOLEAN NOT NULL DEFAULT FALSE,
    past_trips_details TEXT,
    loyalty_reward VARCHAR(50),
    requested_group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 16. REGISTRATION_REQUESTS
CREATE TABLE IF NOT EXISTS public.registration_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    first_name TEXT NOT NULL,
    family_name TEXT NOT NULL,
    gender VARCHAR(1) DEFAULT 'M' CHECK (gender IN ('M', 'F')),
    phone TEXT,
    message TEXT,
    is_former_client BOOLEAN DEFAULT FALSE,
    wants_loyalty_benefits BOOLEAN DEFAULT FALSE,
    group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    status VARCHAR(20) DEFAULT 'PENDING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 17. HAJJ_REQUESTS
CREATE TABLE IF NOT EXISTS public.hajj_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name TEXT NOT NULL,
    family_name TEXT NOT NULL,
    nationality TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    address TEXT NOT NULL,
    people_count INTEGER NOT NULL DEFAULT 1 CHECK (people_count >= 1),
    hajj_year INTEGER NOT NULL DEFAULT 2027,
    has_nusuk_account TEXT DEFAULT 'NON',
    nusuk_account_year TEXT DEFAULT 'NON_APPLICABLE',
    nusuk_account_status TEXT DEFAULT 'NON_VERIFIE',
    availability_slots TEXT,
    admin_notes TEXT,
    status VARCHAR(30) DEFAULT 'PENDING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 18. PILGRIM_FEEDBACKS
CREATE TABLE IF NOT EXISTS public.pilgrim_feedbacks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pilgrim_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
    flight_rating INTEGER CHECK (flight_rating BETWEEN 1 AND 5),
    makkah_hotel_rating INTEGER CHECK (makkah_hotel_rating BETWEEN 1 AND 5),
    madinah_hotel_rating INTEGER CHECK (madinah_hotel_rating BETWEEN 1 AND 5),
    guide_rating INTEGER CHECK (guide_rating BETWEEN 1 AND 5),
    overall_rating INTEGER CHECK (overall_rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 19. SITE_VISITS
CREATE TABLE IF NOT EXISTS public.site_visits (
    page_path TEXT PRIMARY KEY,
    visit_count INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- INDEX DE PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_pilgrims_group ON public.pilgrims(group_id);
CREATE INDEX IF NOT EXISTS idx_pilgrims_family_head ON public.pilgrims(family_head_id);
CREATE INDEX IF NOT EXISTS idx_flight_segments_flight ON public.flight_segments(flight_id);
CREATE INDEX IF NOT EXISTS idx_rooms_hotel ON public.rooms(hotel_id);
CREATE INDEX IF NOT EXISTS idx_group_hotel_stays_group ON public.group_hotel_stays(group_id);
CREATE INDEX IF NOT EXISTS idx_group_hotel_stays_hotel ON public.group_hotel_stays(hotel_id);
CREATE INDEX IF NOT EXISTS idx_room_assignments_group ON public.room_assignments(group_id);
CREATE INDEX IF NOT EXISTS idx_room_assignments_pilgrim ON public.room_assignments(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_group_activities_group ON public.group_activities(group_id);
CREATE INDEX IF NOT EXISTS idx_notifications_group ON public.notifications(group_id);
CREATE INDEX IF NOT EXISTS idx_notifications_pilgrim ON public.notifications(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_payments_pilgrim ON public.payments(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_assistance_pilgrim ON public.assistance_requests(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_assistance_status ON public.assistance_requests(status);
CREATE INDEX IF NOT EXISTS idx_user_documents_user ON public.user_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_departure_requests_pilgrim ON public.departure_requests(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_registration_requests_status ON public.registration_requests(status);
CREATE INDEX IF NOT EXISTS idx_registration_requests_group_id ON public.registration_requests(group_id);
CREATE INDEX IF NOT EXISTS idx_hajj_requests_status ON public.hajj_requests(status);
CREATE INDEX IF NOT EXISTS idx_departure_requests_requested_group_id ON public.departure_requests(requested_group_id);
CREATE INDEX IF NOT EXISTS idx_group_logistics_flight_departure_id ON public.group_logistics(flight_departure_id);
CREATE INDEX IF NOT EXISTS idx_group_logistics_flight_return_id ON public.group_logistics(flight_return_id);
CREATE INDEX IF NOT EXISTS idx_pilgrim_feedbacks_group_id ON public.pilgrim_feedbacks(group_id);
CREATE INDEX IF NOT EXISTS idx_room_assignments_hotel_stay_id ON public.room_assignments(hotel_stay_id);
CREATE INDEX IF NOT EXISTS idx_room_assignments_room_id ON public.room_assignments(room_id);

-- RLS SUR LES 22 TABLES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilgrims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flight_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_logistics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_hotel_stays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ritual_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departure_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hajj_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pilgrim_feedbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;

-- Catalogue public (lecture seule)
DROP POLICY IF EXISTS "Public can read active groups" ON public.groups;
CREATE POLICY "Public can read active groups" ON public.groups
    FOR SELECT TO anon, authenticated
    USING (status IN ('En préparation', 'Complet'));

DROP POLICY IF EXISTS "Public can read group hotel stays" ON public.group_hotel_stays;
CREATE POLICY "Public can read group hotel stays" ON public.group_hotel_stays
    FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public can read hotels" ON public.hotels;
CREATE POLICY "Public can read hotels" ON public.hotels
    FOR SELECT TO anon, authenticated
    USING (true);

-- Formulaires publics (INSERT uniquement, lecture réservée au Backoffice service_role)
DROP POLICY IF EXISTS "Public can submit registration requests" ON public.registration_requests;
CREATE POLICY "Public can submit registration requests" ON public.registration_requests
    FOR INSERT TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Public can submit hajj requests" ON public.hajj_requests;
CREATE POLICY "Public can submit hajj requests" ON public.hajj_requests
    FOR INSERT TO anon, authenticated
    WITH CHECK (true);

-- Compteur de visites (pas de DELETE public)
DROP POLICY IF EXISTS "Public can read site visits" ON public.site_visits;
CREATE POLICY "Public can read site visits" ON public.site_visits
    FOR SELECT TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public can insert site visits" ON public.site_visits;
CREATE POLICY "Public can insert site visits" ON public.site_visits
    FOR INSERT TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Public can update site visits" ON public.site_visits;
CREATE POLICY "Public can update site visits" ON public.site_visits
    FOR UPDATE TO anon, authenticated
    USING (true)
    WITH CHECK (true);

-- Espace Pèlerin : isolation stricte (select auth.uid())
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile" ON public.profiles
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = id)
    WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can read own pilgrim record" ON public.pilgrims;
CREATE POLICY "Users can read own pilgrim record" ON public.pilgrims
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can manage own documents" ON public.user_documents;
CREATE POLICY "Users can manage own documents" ON public.user_documents
    FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can manage own rituals" ON public.ritual_progress;
CREATE POLICY "Users can manage own rituals" ON public.ritual_progress
    FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can manage own departure requests" ON public.departure_requests;
CREATE POLICY "Users can manage own departure requests" ON public.departure_requests
    FOR ALL TO authenticated
    USING ((select auth.uid()) = pilgrim_id)
    WITH CHECK ((select auth.uid()) = pilgrim_id);

DROP POLICY IF EXISTS "Users can manage own assistance requests" ON public.assistance_requests;
CREATE POLICY "Users can manage own assistance requests" ON public.assistance_requests
    FOR ALL TO authenticated
    USING ((select auth.uid()) = pilgrim_id)
    WITH CHECK ((select auth.uid()) = pilgrim_id);

DROP POLICY IF EXISTS "Pilgrims read own notifications" ON public.notifications;
CREATE POLICY "Pilgrims read own notifications" ON public.notifications
    FOR SELECT TO authenticated
    USING (
        pilgrim_id = (select auth.uid())
        OR group_id IN (SELECT group_id FROM public.pilgrims WHERE id = (select auth.uid()))
    );

DROP POLICY IF EXISTS "Pilgrims read own payments" ON public.payments;
CREATE POLICY "Pilgrims read own payments" ON public.payments
    FOR SELECT TO authenticated
    USING (pilgrim_id = (select auth.uid()));

DROP POLICY IF EXISTS "Pilgrims manage own feedback" ON public.pilgrim_feedbacks;
CREATE POLICY "Pilgrims manage own feedback" ON public.pilgrim_feedbacks
    FOR ALL TO authenticated
    USING (pilgrim_id = (select auth.uid()))
    WITH CHECK (pilgrim_id = (select auth.uid()));

-- Buckets Storage (pelerin-documents privé, flyers publics)
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('pelerin-documents', 'pelerin-documents', false),
    ('group-flyers', 'group-flyers', true),
    ('public-flyers', 'public-flyers', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read flyer buckets" ON storage.objects;
CREATE POLICY "Public read flyer buckets" ON storage.objects
    FOR SELECT TO anon, authenticated
    USING (bucket_id IN ('group-flyers', 'public-flyers'));

DROP POLICY IF EXISTS "Authenticated insert flyer buckets" ON storage.objects;
CREATE POLICY "Authenticated insert flyer buckets" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id IN ('group-flyers', 'public-flyers'));

DROP POLICY IF EXISTS "Authenticated update flyer buckets" ON storage.objects;
CREATE POLICY "Authenticated update flyer buckets" ON storage.objects
    FOR UPDATE TO authenticated
    USING (bucket_id IN ('group-flyers', 'public-flyers'))
    WITH CHECK (bucket_id IN ('group-flyers', 'public-flyers'));

DROP POLICY IF EXISTS "Authenticated delete flyer buckets" ON storage.objects;
CREATE POLICY "Authenticated delete flyer buckets" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id IN ('group-flyers', 'public-flyers'));

-- ==============================================================================
-- DATA API GRANTS (Moindre privilège — requis sur nouveaux projets Supabase)
-- ==============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

GRANT SELECT ON public.groups, public.group_hotel_stays, public.hotels TO anon, authenticated;
GRANT INSERT ON public.registration_requests, public.hajj_requests TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.site_visits TO anon, authenticated;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.pilgrims, public.notifications, public.payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.user_documents,
    public.ritual_progress,
    public.departure_requests,
    public.assistance_requests,
    public.pilgrim_feedbacks
TO authenticated;

NOTIFY pgrst, 'reload schema';
