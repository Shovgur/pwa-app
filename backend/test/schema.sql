--
-- PostgreSQL database dump
--


-- Dumped from database version 14.25 (Ubuntu 14.25-0ubuntu0.22.04.2)
-- Dumped by pg_dump version 14.25 (Ubuntu 14.25-0ubuntu0.22.04.2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: booking_status_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.booking_status_log (
    id integer NOT NULL,
    booking_id integer NOT NULL,
    from_status character varying(50),
    to_status character varying(50) NOT NULL,
    changed_by_type character varying(20),
    changed_by_id integer,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: booking_status_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.booking_status_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: booking_status_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.booking_status_log_id_seq OWNED BY public.booking_status_log.id;


--
-- Name: bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.bookings (
    id integer NOT NULL,
    user_id integer,
    object_id integer,
    booking_date date NOT NULL,
    booking_time time without time zone NOT NULL,
    duration_minutes integer,
    price integer NOT NULL,
    status character varying(50) DEFAULT 'confirmed'::character varying,
    qr_code text,
    created_at timestamp without time zone DEFAULT now(),
    partner_venue_id integer,
    venue_ref character varying(100),
    venue_name character varying(255),
    venue_kind character varying(50),
    venue_sport character varying(100),
    venue_address character varying(300),
    venue_emoji character varying(20),
    venue_color character varying(20),
    payment_method character varying(50) DEFAULT 'online'::character varying,
    code character varying(50),
    yookassa_payment_id character varying(64),
    payment_status character varying(32) DEFAULT 'none'::character varying,
    cancel_reason text,
    cancel_reason_code text,
    payment_expires_at timestamp with time zone,
    partner_meta jsonb,
    CONSTRAINT bookings_venue_kind_check CHECK (((venue_kind)::text = ANY ((ARRAY['sport'::character varying, 'pool'::character varying, 'loft'::character varying, 'meeting'::character varying, 'poker'::character varying])::text[])))
);


--
-- Name: bookings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.bookings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: bookings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.bookings_id_seq OWNED BY public.bookings.id;


--
-- Name: client_review_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_review_photos (
    id integer NOT NULL,
    review_id integer NOT NULL,
    partner_id integer NOT NULL,
    storage_key text NOT NULL,
    mime text NOT NULL,
    size_bytes integer DEFAULT 0 NOT NULL,
    sha256 text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: client_review_photos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.client_review_photos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: client_review_photos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.client_review_photos_id_seq OWNED BY public.client_review_photos.id;


--
-- Name: client_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_reviews (
    id integer NOT NULL,
    partner_booking_id integer NOT NULL,
    partner_id integer NOT NULL,
    venue_id integer,
    author_staff_id integer,
    client_user_id integer,
    client_phone_norm text,
    rating smallint NOT NULL,
    presets text[] DEFAULT '{}'::text[] NOT NULL,
    body character varying(300) DEFAULT ''::character varying NOT NULL,
    status text DEFAULT 'published'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_reviews_identity_chk CHECK (((client_user_id IS NOT NULL) OR ((client_phone_norm IS NOT NULL) AND (client_phone_norm <> ''::text)))),
    CONSTRAINT client_reviews_rating_check CHECK (((rating >= 1) AND (rating <= 5))),
    CONSTRAINT client_reviews_status_check CHECK ((status = ANY (ARRAY['published'::text, 'hidden'::text])))
);


--
-- Name: client_reviews_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.client_reviews_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: client_reviews_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.client_reviews_id_seq OWNED BY public.client_reviews.id;


--
-- Name: objects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.objects (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    partner_id character varying(255),
    category character varying(100),
    city character varying(100),
    image_url character varying(500),
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: objects_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.objects_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: objects_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.objects_id_seq OWNED BY public.objects.id;


--
-- Name: partner_applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_applications (
    id integer NOT NULL,
    venue_name character varying(255) NOT NULL,
    venue_type character varying(100) NOT NULL,
    city character varying(100) NOT NULL,
    contact_name character varying(255) NOT NULL,
    phone character varying(50) NOT NULL,
    email character varying(255) NOT NULL,
    status character varying(50) DEFAULT 'new'::character varying,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: partner_applications_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_applications_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_applications_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_applications_id_seq OWNED BY public.partner_applications.id;


--
-- Name: partner_bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_bookings (
    id integer NOT NULL,
    partner_id integer,
    code character varying(50) NOT NULL,
    customer_name character varying(255) NOT NULL,
    customer_phone character varying(50) NOT NULL,
    venue_name character varying(255) NOT NULL,
    venue_kind character varying(50) NOT NULL,
    date date NOT NULL,
    time_from time without time zone NOT NULL,
    time_to time without time zone NOT NULL,
    guests integer DEFAULT 1,
    amount integer NOT NULL,
    paid_amount integer DEFAULT 0,
    payment_method character varying(50) DEFAULT 'cash'::character varying,
    status character varying(50) DEFAULT 'pending'::character varying,
    comment text,
    created_at timestamp without time zone DEFAULT now(),
    venue_id integer,
    request_callback boolean DEFAULT false,
    cancel_reason text,
    cancel_reason_code text,
    user_id integer,
    completed_at timestamp with time zone
);


--
-- Name: partner_bookings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_bookings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_bookings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_bookings_id_seq OWNED BY public.partner_bookings.id;


--
-- Name: partner_commissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_commissions (
    id integer NOT NULL,
    partner_name character varying(255),
    total_clicks integer DEFAULT 0,
    total_conversions integer DEFAULT 0,
    commission_amount integer DEFAULT 0,
    month character varying(7),
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: partner_commissions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_commissions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_commissions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_commissions_id_seq OWNED BY public.partner_commissions.id;


--
-- Name: partner_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_staff (
    id integer NOT NULL,
    partner_id integer,
    name character varying(255) NOT NULL,
    login character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT now(),
    last_login_at timestamp without time zone
);


--
-- Name: partner_staff_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_staff_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_staff_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_staff_id_seq OWNED BY public.partner_staff.id;


--
-- Name: partner_telegram_links; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_telegram_links (
    id integer NOT NULL,
    company_id integer NOT NULL,
    staff_id integer NOT NULL,
    venue_id integer NOT NULL,
    chat_id bigint,
    link_code character varying(32),
    link_expires_at timestamp with time zone,
    linked_at timestamp with time zone,
    is_active boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: partner_telegram_links_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_telegram_links_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_telegram_links_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_telegram_links_id_seq OWNED BY public.partner_telegram_links.id;


--
-- Name: partner_venue_duration_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_venue_duration_prices (
    id integer NOT NULL,
    venue_id integer NOT NULL,
    label character varying(100) DEFAULT ''::character varying NOT NULL,
    hours integer NOT NULL,
    price integer NOT NULL,
    CONSTRAINT partner_venue_duration_prices_hours_check CHECK ((hours > 0)),
    CONSTRAINT partner_venue_duration_prices_price_check CHECK ((price > 0))
);


--
-- Name: partner_venue_duration_prices_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_venue_duration_prices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_venue_duration_prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_venue_duration_prices_id_seq OWNED BY public.partner_venue_duration_prices.id;


--
-- Name: partner_venue_extras; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_venue_extras (
    id integer NOT NULL,
    venue_id integer NOT NULL,
    name character varying(200) NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    price integer NOT NULL,
    billing character varying(20) NOT NULL,
    CONSTRAINT partner_venue_extras_billing_check CHECK (((billing)::text = ANY (ARRAY[('per_booking'::character varying)::text, ('per_hour'::character varying)::text, ('per_person'::character varying)::text]))),
    CONSTRAINT partner_venue_extras_price_check CHECK ((price > 0))
);


--
-- Name: partner_venue_extras_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_venue_extras_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_venue_extras_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_venue_extras_id_seq OWNED BY public.partner_venue_extras.id;


--
-- Name: partner_venue_photos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_venue_photos (
    id integer NOT NULL,
    venue_id integer NOT NULL,
    url text NOT NULL,
    is_cover boolean DEFAULT false NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL
);


--
-- Name: partner_venue_photos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_venue_photos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_venue_photos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_venue_photos_id_seq OWNED BY public.partner_venue_photos.id;


--
-- Name: partner_venue_promotions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_venue_promotions (
    id integer NOT NULL,
    venue_id integer NOT NULL,
    partner_id integer NOT NULL,
    created_by_staff_id integer,
    title character varying(200) NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    promo_type character varying(50) DEFAULT 'custom'::character varying NOT NULL,
    discount_percent integer,
    discount_amount integer,
    time_from time without time zone,
    time_to time without time zone,
    starts_at date,
    ends_at date,
    is_active boolean DEFAULT true NOT NULL,
    is_featured boolean DEFAULT false NOT NULL,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: partner_venue_promotions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_venue_promotions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_venue_promotions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_venue_promotions_id_seq OWNED BY public.partner_venue_promotions.id;


--
-- Name: partner_venue_time_prices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_venue_time_prices (
    id integer NOT NULL,
    venue_id integer NOT NULL,
    label character varying(100) DEFAULT ''::character varying NOT NULL,
    time_from time without time zone NOT NULL,
    time_to time without time zone NOT NULL,
    price_per_hour integer NOT NULL,
    CONSTRAINT partner_venue_time_prices_price_per_hour_check CHECK ((price_per_hour > 0))
);


--
-- Name: partner_venue_time_prices_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_venue_time_prices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_venue_time_prices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_venue_time_prices_id_seq OWNED BY public.partner_venue_time_prices.id;


--
-- Name: partner_venues; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partner_venues (
    id integer NOT NULL,
    partner_id integer NOT NULL,
    name character varying(200) NOT NULL,
    venue_kind character varying(20) NOT NULL,
    city character varying(100) NOT NULL,
    address character varying(300) NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    base_price_per_hour integer DEFAULT 0 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    amenities jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lat double precision,
    lng double precision,
    sport_type character varying(50),
    managed_by_staff_id integer,
    rating_avg numeric(3,2),
    rating_count integer DEFAULT 0 NOT NULL,
    external_ref character varying(80),
    CONSTRAINT partner_venues_venue_kind_check CHECK (((venue_kind)::text = ANY ((ARRAY['sport'::character varying, 'pool'::character varying, 'loft'::character varying, 'meeting'::character varying, 'poker'::character varying])::text[])))
);


--
-- Name: partner_venues_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partner_venues_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partner_venues_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partner_venues_id_seq OWNED BY public.partner_venues.id;


--
-- Name: partners; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.partners (
    id integer NOT NULL,
    company_name character varying(255) NOT NULL,
    login character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
    email character varying(255),
    phone character varying(50),
    city character varying(100),
    commission_percent integer DEFAULT 30,
    status character varying(50) DEFAULT 'active'::character varying,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: partners_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.partners_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: partners_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.partners_id_seq OWNED BY public.partners.id;


--
-- Name: review_moderation_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.review_moderation_log (
    id integer NOT NULL,
    review_type text NOT NULL,
    review_id integer NOT NULL,
    action text NOT NULL,
    flags jsonb DEFAULT '[]'::jsonb NOT NULL,
    actor text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT review_moderation_log_review_type_check CHECK ((review_type = ANY (ARRAY['venue'::text, 'client'::text])))
);


--
-- Name: review_moderation_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.review_moderation_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: review_moderation_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.review_moderation_log_id_seq OWNED BY public.review_moderation_log.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    email character varying(255) NOT NULL,
    name character varying(255),
    phone character varying(20),
    is_verified boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT now(),
    updated_at timestamp without time zone DEFAULT now(),
    password_hash character varying(255),
    password_version integer DEFAULT 1 NOT NULL
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: venue_review_replies; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.venue_review_replies (
    id integer NOT NULL,
    review_id integer NOT NULL,
    partner_id integer NOT NULL,
    staff_id integer,
    author_role text NOT NULL,
    body character varying(1000) NOT NULL,
    status text DEFAULT 'published'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT venue_review_replies_author_role_check CHECK ((author_role = ANY (ARRAY['owner'::text, 'manager'::text]))),
    CONSTRAINT venue_review_replies_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'published'::text, 'rejected'::text, 'hidden'::text])))
);


--
-- Name: venue_review_replies_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.venue_review_replies_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: venue_review_replies_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.venue_review_replies_id_seq OWNED BY public.venue_review_replies.id;


--
-- Name: venue_reviews; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.venue_reviews (
    id integer NOT NULL,
    partner_booking_id integer NOT NULL,
    booking_code text,
    venue_id integer NOT NULL,
    partner_id integer NOT NULL,
    user_id integer NOT NULL,
    rating smallint NOT NULL,
    tags text[] DEFAULT '{}'::text[] NOT NULL,
    body text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    moderation_flags jsonb DEFAULT '[]'::jsonb NOT NULL,
    moderated_at timestamp with time zone,
    slot_end timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT venue_reviews_rating_check CHECK (((rating >= 1) AND (rating <= 5))),
    CONSTRAINT venue_reviews_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'published'::text, 'rejected'::text, 'hidden'::text])))
);


--
-- Name: venue_reviews_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.venue_reviews_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: venue_reviews_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.venue_reviews_id_seq OWNED BY public.venue_reviews.id;


--
-- Name: venue_view_dedupe; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.venue_view_dedupe (
    venue_id integer NOT NULL,
    visitor_key text NOT NULL,
    last_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: venue_views_daily; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.venue_views_daily (
    venue_id integer NOT NULL,
    day date NOT NULL,
    count integer DEFAULT 0 NOT NULL
);


--
-- Name: verification_codes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.verification_codes (
    id integer NOT NULL,
    user_id integer,
    email character varying(255),
    code character varying(6) NOT NULL,
    code_type character varying(50),
    expires_at timestamp without time zone NOT NULL,
    is_used boolean DEFAULT false,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: verification_codes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.verification_codes_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: verification_codes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.verification_codes_id_seq OWNED BY public.verification_codes.id;


--
-- Name: booking_status_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.booking_status_log ALTER COLUMN id SET DEFAULT nextval('public.booking_status_log_id_seq'::regclass);


--
-- Name: bookings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings ALTER COLUMN id SET DEFAULT nextval('public.bookings_id_seq'::regclass);


--
-- Name: client_review_photos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_review_photos ALTER COLUMN id SET DEFAULT nextval('public.client_review_photos_id_seq'::regclass);


--
-- Name: client_reviews id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews ALTER COLUMN id SET DEFAULT nextval('public.client_reviews_id_seq'::regclass);


--
-- Name: objects id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objects ALTER COLUMN id SET DEFAULT nextval('public.objects_id_seq'::regclass);


--
-- Name: partner_applications id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_applications ALTER COLUMN id SET DEFAULT nextval('public.partner_applications_id_seq'::regclass);


--
-- Name: partner_bookings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_bookings ALTER COLUMN id SET DEFAULT nextval('public.partner_bookings_id_seq'::regclass);


--
-- Name: partner_commissions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_commissions ALTER COLUMN id SET DEFAULT nextval('public.partner_commissions_id_seq'::regclass);


--
-- Name: partner_staff id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_staff ALTER COLUMN id SET DEFAULT nextval('public.partner_staff_id_seq'::regclass);


--
-- Name: partner_telegram_links id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_telegram_links ALTER COLUMN id SET DEFAULT nextval('public.partner_telegram_links_id_seq'::regclass);


--
-- Name: partner_venue_duration_prices id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_duration_prices ALTER COLUMN id SET DEFAULT nextval('public.partner_venue_duration_prices_id_seq'::regclass);


--
-- Name: partner_venue_extras id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_extras ALTER COLUMN id SET DEFAULT nextval('public.partner_venue_extras_id_seq'::regclass);


--
-- Name: partner_venue_photos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_photos ALTER COLUMN id SET DEFAULT nextval('public.partner_venue_photos_id_seq'::regclass);


--
-- Name: partner_venue_promotions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_promotions ALTER COLUMN id SET DEFAULT nextval('public.partner_venue_promotions_id_seq'::regclass);


--
-- Name: partner_venue_time_prices id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_time_prices ALTER COLUMN id SET DEFAULT nextval('public.partner_venue_time_prices_id_seq'::regclass);


--
-- Name: partner_venues id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venues ALTER COLUMN id SET DEFAULT nextval('public.partner_venues_id_seq'::regclass);


--
-- Name: partners id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partners ALTER COLUMN id SET DEFAULT nextval('public.partners_id_seq'::regclass);


--
-- Name: review_moderation_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_moderation_log ALTER COLUMN id SET DEFAULT nextval('public.review_moderation_log_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: venue_review_replies id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_review_replies ALTER COLUMN id SET DEFAULT nextval('public.venue_review_replies_id_seq'::regclass);


--
-- Name: venue_reviews id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_reviews ALTER COLUMN id SET DEFAULT nextval('public.venue_reviews_id_seq'::regclass);


--
-- Name: verification_codes id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_codes ALTER COLUMN id SET DEFAULT nextval('public.verification_codes_id_seq'::regclass);


--
-- Name: booking_status_log booking_status_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.booking_status_log
    ADD CONSTRAINT booking_status_log_pkey PRIMARY KEY (id);


--
-- Name: bookings bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_pkey PRIMARY KEY (id);


--
-- Name: client_review_photos client_review_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_review_photos
    ADD CONSTRAINT client_review_photos_pkey PRIMARY KEY (id);


--
-- Name: client_reviews client_reviews_partner_booking_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews
    ADD CONSTRAINT client_reviews_partner_booking_id_key UNIQUE (partner_booking_id);


--
-- Name: client_reviews client_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews
    ADD CONSTRAINT client_reviews_pkey PRIMARY KEY (id);


--
-- Name: objects objects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.objects
    ADD CONSTRAINT objects_pkey PRIMARY KEY (id);


--
-- Name: partner_applications partner_applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_applications
    ADD CONSTRAINT partner_applications_pkey PRIMARY KEY (id);


--
-- Name: partner_bookings partner_bookings_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_bookings
    ADD CONSTRAINT partner_bookings_code_key UNIQUE (code);


--
-- Name: partner_bookings partner_bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_bookings
    ADD CONSTRAINT partner_bookings_pkey PRIMARY KEY (id);


--
-- Name: partner_commissions partner_commissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_commissions
    ADD CONSTRAINT partner_commissions_pkey PRIMARY KEY (id);


--
-- Name: partner_staff partner_staff_login_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_staff
    ADD CONSTRAINT partner_staff_login_key UNIQUE (login);


--
-- Name: partner_staff partner_staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_staff
    ADD CONSTRAINT partner_staff_pkey PRIMARY KEY (id);


--
-- Name: partner_telegram_links partner_telegram_links_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_telegram_links
    ADD CONSTRAINT partner_telegram_links_pkey PRIMARY KEY (id);


--
-- Name: partner_venue_duration_prices partner_venue_duration_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_duration_prices
    ADD CONSTRAINT partner_venue_duration_prices_pkey PRIMARY KEY (id);


--
-- Name: partner_venue_extras partner_venue_extras_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_extras
    ADD CONSTRAINT partner_venue_extras_pkey PRIMARY KEY (id);


--
-- Name: partner_venue_photos partner_venue_photos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_photos
    ADD CONSTRAINT partner_venue_photos_pkey PRIMARY KEY (id);


--
-- Name: partner_venue_promotions partner_venue_promotions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_promotions
    ADD CONSTRAINT partner_venue_promotions_pkey PRIMARY KEY (id);


--
-- Name: partner_venue_time_prices partner_venue_time_prices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_time_prices
    ADD CONSTRAINT partner_venue_time_prices_pkey PRIMARY KEY (id);


--
-- Name: partner_venues partner_venues_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venues
    ADD CONSTRAINT partner_venues_pkey PRIMARY KEY (id);


--
-- Name: partners partners_login_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partners
    ADD CONSTRAINT partners_login_key UNIQUE (login);


--
-- Name: partners partners_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partners
    ADD CONSTRAINT partners_pkey PRIMARY KEY (id);


--
-- Name: review_moderation_log review_moderation_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.review_moderation_log
    ADD CONSTRAINT review_moderation_log_pkey PRIMARY KEY (id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: venue_review_replies venue_review_replies_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_review_replies
    ADD CONSTRAINT venue_review_replies_pkey PRIMARY KEY (id);


--
-- Name: venue_review_replies venue_review_replies_review_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_review_replies
    ADD CONSTRAINT venue_review_replies_review_id_key UNIQUE (review_id);


--
-- Name: venue_reviews venue_reviews_partner_booking_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_reviews
    ADD CONSTRAINT venue_reviews_partner_booking_id_key UNIQUE (partner_booking_id);


--
-- Name: venue_reviews venue_reviews_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_reviews
    ADD CONSTRAINT venue_reviews_pkey PRIMARY KEY (id);


--
-- Name: venue_view_dedupe venue_view_dedupe_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_view_dedupe
    ADD CONSTRAINT venue_view_dedupe_pkey PRIMARY KEY (venue_id, visitor_key);


--
-- Name: venue_views_daily venue_views_daily_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_views_daily
    ADD CONSTRAINT venue_views_daily_pkey PRIMARY KEY (venue_id, day);


--
-- Name: verification_codes verification_codes_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_codes
    ADD CONSTRAINT verification_codes_code_key UNIQUE (code);


--
-- Name: verification_codes verification_codes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_codes
    ADD CONSTRAINT verification_codes_pkey PRIMARY KEY (id);


--
-- Name: idx_bookings_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bookings_date ON public.bookings USING btree (booking_date);


--
-- Name: idx_bookings_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_bookings_user_id ON public.bookings USING btree (user_id);


--
-- Name: idx_client_review_photos_review; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_client_review_photos_review ON public.client_review_photos USING btree (review_id);


--
-- Name: idx_client_reviews_partner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_client_reviews_partner ON public.client_reviews USING btree (partner_id, created_at DESC);


--
-- Name: idx_client_reviews_phone_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_client_reviews_phone_created ON public.client_reviews USING btree (client_phone_norm, created_at DESC);


--
-- Name: idx_client_reviews_user_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_client_reviews_user_created ON public.client_reviews USING btree (client_user_id, created_at DESC);


--
-- Name: idx_objects_category; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_objects_category ON public.objects USING btree (category);


--
-- Name: idx_partner_bookings_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_bookings_code ON public.partner_bookings USING btree (code);


--
-- Name: idx_partner_bookings_partner_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_bookings_partner_status ON public.partner_bookings USING btree (partner_id, status);


--
-- Name: idx_partner_bookings_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_bookings_user_id ON public.partner_bookings USING btree (user_id);


--
-- Name: idx_partner_venue_duration_venue; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_venue_duration_venue ON public.partner_venue_duration_prices USING btree (venue_id);


--
-- Name: idx_partner_venue_extras_venue; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_venue_extras_venue ON public.partner_venue_extras USING btree (venue_id);


--
-- Name: idx_partner_venue_photos_venue; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_venue_photos_venue ON public.partner_venue_photos USING btree (venue_id);


--
-- Name: idx_partner_venue_promotions_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_venue_promotions_active ON public.partner_venue_promotions USING btree (is_active, is_featured);


--
-- Name: idx_partner_venue_promotions_venue; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_venue_promotions_venue ON public.partner_venue_promotions USING btree (venue_id);


--
-- Name: idx_partner_venue_time_venue; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_venue_time_venue ON public.partner_venue_time_prices USING btree (venue_id);


--
-- Name: idx_partner_venues_partner; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_partner_venues_partner ON public.partner_venues USING btree (partner_id);


--
-- Name: idx_users_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_users_email ON public.users USING btree (email);


--
-- Name: idx_venue_reviews_pending; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_venue_reviews_pending ON public.venue_reviews USING btree (status) WHERE (status = 'pending'::text);


--
-- Name: idx_venue_reviews_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_venue_reviews_user ON public.venue_reviews USING btree (user_id, created_at DESC);


--
-- Name: idx_venue_reviews_venue_status_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_venue_reviews_venue_status_created ON public.venue_reviews USING btree (venue_id, status, created_at DESC);


--
-- Name: idx_verification_codes_code; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_verification_codes_code ON public.verification_codes USING btree (code);


--
-- Name: idx_verification_codes_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_verification_codes_email ON public.verification_codes USING btree (email);


--
-- Name: partner_telegram_links_chat_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX partner_telegram_links_chat_idx ON public.partner_telegram_links USING btree (chat_id) WHERE (chat_id IS NOT NULL);


--
-- Name: partner_telegram_links_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX partner_telegram_links_code_idx ON public.partner_telegram_links USING btree (link_code) WHERE (link_code IS NOT NULL);


--
-- Name: partner_telegram_links_venue_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX partner_telegram_links_venue_uidx ON public.partner_telegram_links USING btree (venue_id);


--
-- Name: partner_venues_external_ref_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX partner_venues_external_ref_uidx ON public.partner_venues USING btree (external_ref) WHERE (external_ref IS NOT NULL);


--
-- Name: booking_status_log booking_status_log_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.booking_status_log
    ADD CONSTRAINT booking_status_log_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.partner_bookings(id) ON DELETE CASCADE;


--
-- Name: bookings bookings_object_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_object_id_fkey FOREIGN KEY (object_id) REFERENCES public.objects(id);


--
-- Name: bookings bookings_partner_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_partner_venue_id_fkey FOREIGN KEY (partner_venue_id) REFERENCES public.partner_venues(id) ON DELETE SET NULL;


--
-- Name: bookings bookings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.bookings
    ADD CONSTRAINT bookings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: client_review_photos client_review_photos_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_review_photos
    ADD CONSTRAINT client_review_photos_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: client_review_photos client_review_photos_review_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_review_photos
    ADD CONSTRAINT client_review_photos_review_id_fkey FOREIGN KEY (review_id) REFERENCES public.client_reviews(id) ON DELETE CASCADE;


--
-- Name: client_reviews client_reviews_author_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews
    ADD CONSTRAINT client_reviews_author_staff_id_fkey FOREIGN KEY (author_staff_id) REFERENCES public.partner_staff(id) ON DELETE SET NULL;


--
-- Name: client_reviews client_reviews_client_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews
    ADD CONSTRAINT client_reviews_client_user_id_fkey FOREIGN KEY (client_user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: client_reviews client_reviews_partner_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews
    ADD CONSTRAINT client_reviews_partner_booking_id_fkey FOREIGN KEY (partner_booking_id) REFERENCES public.partner_bookings(id) ON DELETE CASCADE;


--
-- Name: client_reviews client_reviews_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews
    ADD CONSTRAINT client_reviews_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: client_reviews client_reviews_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_reviews
    ADD CONSTRAINT client_reviews_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE SET NULL;


--
-- Name: partner_bookings partner_bookings_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_bookings
    ADD CONSTRAINT partner_bookings_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_bookings partner_bookings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_bookings
    ADD CONSTRAINT partner_bookings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: partner_staff partner_staff_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_staff
    ADD CONSTRAINT partner_staff_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_telegram_links partner_telegram_links_company_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_telegram_links
    ADD CONSTRAINT partner_telegram_links_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_telegram_links partner_telegram_links_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_telegram_links
    ADD CONSTRAINT partner_telegram_links_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.partner_staff(id) ON DELETE CASCADE;


--
-- Name: partner_telegram_links partner_telegram_links_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_telegram_links
    ADD CONSTRAINT partner_telegram_links_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: partner_venue_duration_prices partner_venue_duration_prices_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_duration_prices
    ADD CONSTRAINT partner_venue_duration_prices_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: partner_venue_extras partner_venue_extras_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_extras
    ADD CONSTRAINT partner_venue_extras_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: partner_venue_photos partner_venue_photos_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_photos
    ADD CONSTRAINT partner_venue_photos_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: partner_venue_promotions partner_venue_promotions_created_by_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_promotions
    ADD CONSTRAINT partner_venue_promotions_created_by_staff_id_fkey FOREIGN KEY (created_by_staff_id) REFERENCES public.partner_staff(id) ON DELETE SET NULL;


--
-- Name: partner_venue_promotions partner_venue_promotions_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_promotions
    ADD CONSTRAINT partner_venue_promotions_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: partner_venue_promotions partner_venue_promotions_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_promotions
    ADD CONSTRAINT partner_venue_promotions_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: partner_venue_time_prices partner_venue_time_prices_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venue_time_prices
    ADD CONSTRAINT partner_venue_time_prices_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: partner_venues partner_venues_managed_by_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venues
    ADD CONSTRAINT partner_venues_managed_by_staff_id_fkey FOREIGN KEY (managed_by_staff_id) REFERENCES public.partner_staff(id) ON DELETE SET NULL;


--
-- Name: partner_venues partner_venues_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.partner_venues
    ADD CONSTRAINT partner_venues_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: venue_review_replies venue_review_replies_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_review_replies
    ADD CONSTRAINT venue_review_replies_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: venue_review_replies venue_review_replies_review_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_review_replies
    ADD CONSTRAINT venue_review_replies_review_id_fkey FOREIGN KEY (review_id) REFERENCES public.venue_reviews(id) ON DELETE CASCADE;


--
-- Name: venue_review_replies venue_review_replies_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_review_replies
    ADD CONSTRAINT venue_review_replies_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.partner_staff(id) ON DELETE SET NULL;


--
-- Name: venue_reviews venue_reviews_partner_booking_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_reviews
    ADD CONSTRAINT venue_reviews_partner_booking_id_fkey FOREIGN KEY (partner_booking_id) REFERENCES public.partner_bookings(id) ON DELETE CASCADE;


--
-- Name: venue_reviews venue_reviews_partner_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_reviews
    ADD CONSTRAINT venue_reviews_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;


--
-- Name: venue_reviews venue_reviews_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_reviews
    ADD CONSTRAINT venue_reviews_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: venue_reviews venue_reviews_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_reviews
    ADD CONSTRAINT venue_reviews_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: venue_view_dedupe venue_view_dedupe_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_view_dedupe
    ADD CONSTRAINT venue_view_dedupe_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: venue_views_daily venue_views_daily_venue_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.venue_views_daily
    ADD CONSTRAINT venue_views_daily_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES public.partner_venues(id) ON DELETE CASCADE;


--
-- Name: verification_codes verification_codes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.verification_codes
    ADD CONSTRAINT verification_codes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--


