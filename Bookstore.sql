--
-- PostgreSQL database dump
--

\restrict wq7tGyYBtR4MPrm8qI2jSwbxYGx6NJZBOHEPbKeLkaJstLO2xBdkftEvffW0eJ8

-- Dumped from database version 19.0
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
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
-- Name: books; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.books (
    id integer NOT NULL,
    title character(100) NOT NULL,
    author_id character(100) CONSTRAINT books_author_not_null NOT NULL,
    price numeric NOT NULL,
    cost numeric NOT NULL,
    quantity_available integer NOT NULL,
    genre character(100) NOT NULL,
    date_published date NOT NULL,
    condition character(20) NOT NULL,
    isbn character varying(100) NOT NULL,
    publisher character(100) NOT NULL,
    suppplier_id smallint NOT NULL
);


ALTER TABLE public.books OWNER TO postgres;

--
-- Name: books_id_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

ALTER TABLE public.books ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.books_id_seq
    START WITH 151515
    INCREMENT BY 3
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_cart; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.customer_cart (
    id integer NOT NULL,
    user_id integer
);


ALTER TABLE public.customer_cart OWNER TO postgres;

--
-- Name: customer_order; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.customer_order (
    id integer CONSTRAINT order_id_not_null NOT NULL,
    user_id integer CONSTRAINT order_user_id_not_null NOT NULL,
    subtotal money CONSTRAINT order_subtotal_not_null NOT NULL
);


ALTER TABLE public.customer_order OWNER TO postgres;

--
-- Name: customer_order_item; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.customer_order_item (
    id integer NOT NULL,
    quantity smallint NOT NULL,
    book_id integer NOT NULL,
    unit_price money NOT NULL
);


ALTER TABLE public.customer_order_item OWNER TO postgres;

--
-- Name: sale; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sale (
    id integer NOT NULL,
    staff_id integer NOT NULL,
    subtotal money NOT NULL,
    tax money NOT NULL,
    total money NOT NULL,
    sale_timedate timestamp with time zone NOT NULL,
    isbn character varying NOT NULL
);


ALTER TABLE public.sale OWNER TO postgres;

--
-- Name: staff; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.staff (
    staff_id integer NOT NULL,
    staff_name character(1) NOT NULL,
    staff_password_hash text NOT NULL,
    role character(1) NOT NULL,
    job_title character(1) NOT NULL,
    start_date date NOT NULL
);


ALTER TABLE public.staff OWNER TO postgres;

--
-- Name: supplier; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.supplier (
    id integer CONSTRAINT supplier_supplier_id_not_null NOT NULL,
    name character varying(100) NOT NULL,
    phone_number text NOT NULL,
    email character varying(100) NOT NULL
);


ALTER TABLE public.supplier OWNER TO postgres;

--
-- Name: supplier_orders; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.supplier_orders (
    id integer NOT NULL,
    purchase_item_id integer[] NOT NULL,
    supplier_order_date time with time zone NOT NULL,
    supplier_id integer NOT NULL,
    staff_id integer NOT NULL
);


ALTER TABLE public.supplier_orders OWNER TO postgres;

--
-- Name: user; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public."user" (
    id integer NOT NULL,
    name character(100) NOT NULL,
    email character(100) NOT NULL,
    password_hash text[] CONSTRAINT user_pwhash_not_null NOT NULL,
    role character(100) NOT NULL,
    customer_address character varying(100),
    is_staff boolean NOT NULL,
    staff_id integer
);


ALTER TABLE public."user" OWNER TO postgres;

--
-- Name: books books_author_id; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_author_id UNIQUE (author_id);


--
-- Name: books books_isbn; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_isbn UNIQUE (isbn);


--
-- Name: books books_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT books_pkey PRIMARY KEY (id);


--
-- Name: customer_cart customer_cart_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_cart
    ADD CONSTRAINT customer_cart_pkey PRIMARY KEY (id);


--
-- Name: customer_order_item customer_order_item_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_order_item
    ADD CONSTRAINT customer_order_item_pkey PRIMARY KEY (id);


--
-- Name: customer_order order_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_order
    ADD CONSTRAINT order_pkey PRIMARY KEY (id);


--
-- Name: sale sale_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sale
    ADD CONSTRAINT sale_pkey PRIMARY KEY (id);


--
-- Name: staff staff_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.staff
    ADD CONSTRAINT staff_pkey PRIMARY KEY (staff_id);


--
-- Name: supplier_orders supplier_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.supplier_orders
    ADD CONSTRAINT supplier_orders_pkey PRIMARY KEY (id);


--
-- Name: supplier supplier_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.supplier
    ADD CONSTRAINT supplier_pkey PRIMARY KEY (id);


--
-- Name: user user_email; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_email UNIQUE (email);


--
-- Name: user user_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_pkey PRIMARY KEY (id);


--
-- Name: customer_order_item cust_order_id_bookid_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_order_item
    ADD CONSTRAINT cust_order_id_bookid_fkey FOREIGN KEY (book_id) REFERENCES public.books(id);


--
-- Name: customer_cart customer_cart_cust_id; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_cart
    ADD CONSTRAINT customer_cart_cust_id FOREIGN KEY (user_id) REFERENCES public."user"(id) NOT VALID;


--
-- Name: customer_order customer_order_customer_id; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_order
    ADD CONSTRAINT customer_order_customer_id FOREIGN KEY (user_id) REFERENCES public."user"(id) NOT VALID;


--
-- Name: sale sale_staff_id; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sale
    ADD CONSTRAINT sale_staff_id FOREIGN KEY (staff_id) REFERENCES public.staff(staff_id) NOT VALID;


--
-- Name: supplier_orders supp_order_staff_id; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.supplier_orders
    ADD CONSTRAINT supp_order_staff_id FOREIGN KEY (staff_id) REFERENCES public.staff(staff_id) NOT VALID;


--
-- Name: books supplier_id; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.books
    ADD CONSTRAINT supplier_id FOREIGN KEY (suppplier_id) REFERENCES public.supplier(id) NOT VALID;


--
-- Name: user user_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.staff(staff_id) NOT VALID;


--
-- PostgreSQL database dump complete
--

\unrestrict wq7tGyYBtR4MPrm8qI2jSwbxYGx6NJZBOHEPbKeLkaJstLO2xBdkftEvffW0eJ8

