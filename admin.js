(function () {
    "use strict";

    const config = window.AMANDA_SITE_CONFIG;
    if (!config) return;

    const fallbackContent = {
        homepage: {
            kicker: "Medical · Wellness · Aesthetics",
            headline: "Care that feels personal, from the very first hello.",
            intro: "Amanda brings medical care, wellness support, and aesthetic services together in one welcoming practice—so caring for yourself can feel comfortable, clear, and refreshingly human.",
            start_label: "Start Here",
            start_heading: "What brings you in today?",
            start_note: "Choose Medical Care or Spa & Wellness on the next screen.",
            provider_name: "Amanda Dech, FNP-C",
            provider_title: "Family Nurse Practitioner",
            provider_blurb: "Clinical knowledge with a warm, practical approach to the way you want to feel."
        },
        care_paths: {
            spa_label: "The Glow Path",
            spa_title: "Spa Day",
            spa_subtitle: "Aesthetics, Wellness & Glow",
            spa_note: "Botox · Fillers · IV therapy",
            medical_label: "The Care Path",
            medical_title: "Sick Day",
            medical_subtitle: "Primary Care, Wellness & Medical Support",
            medical_note: "Primary care · Labs · Follow-ups"
        },
        staff: {
            primary_name: "Amanda Dech, FNP-C",
            primary_role: "Family Nurse Practitioner",
            primary_bio: "Amanda combines attentive medical care, wellness support, and aesthetic services with a warm, practical approach.",
            members: []
        },
        contact: {
            phone_display: "(219) 419-6311",
            phone_href: "tel:2194196311",
            address: "1531 S Calumet Rd",
            directions_url: "https://www.google.com/maps/search/?api=1&query=1531%20S%20Calumet%20Rd",
            hours_summary: "Appointments are scheduled directly with the office. Call to confirm current availability."
        },
        booking: { square_url: "", square_payment_url: "" },
        launch_checks: {
            services_prices: false,
            office_policies: false,
            contact_details: false,
            staff_details: false,
            photo_permissions: false,
            privacy_notice: false,
            reviewed_at: ""
        },
        images: {
            provider: "",
            spa_path: "https://images.unsplash.com/photo-1512290923902-8a9f81dc236c?auto=format&fit=crop&q=80&w=1400",
            medical_path: "https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&q=80&w=1400",
            office: "",
            staff_banner: "",
            staff_primary: ""
        }
    };

    const state = {
        demo: false,
        accessToken: "",
        refreshToken: "",
        user: null,
        content: clone(fallbackContent),
        testimonials: [],
        galleryItems: []
    };

    const loginView = document.getElementById("login-view");
    const dashboardView = document.getElementById("dashboard-view");
    const loginForm = document.getElementById("login-form");
    const loginMessage = document.getElementById("login-message");
    const demoButton = document.getElementById("demo-button");
    const toast = document.getElementById("admin-toast");
    const isLocalPreview = ["localhost", "127.0.0.1"].includes(location.hostname);
    const photoWarningDialog = document.getElementById("photo-warning-dialog");
    const photoWarningForm = document.getElementById("photo-warning-form");
    const patientPhotoConfirmation = document.getElementById("patient-photo-confirmation");
    const patientPhotoAuthorized = document.getElementById("patient-photo-authorized");
    const photoWarningContinue = document.getElementById("photo-warning-continue");
    const squareUrlInput = document.querySelector('[name="square_url"]');
    const squarePaymentUrlInput = document.querySelector('[name="square_payment_url"]');
    const squareInputs = [squareUrlInput, squarePaymentUrlInput].filter(Boolean);
    const squareLinkDialog = document.getElementById("square-link-dialog");
    let squareHelpShown = false;
    let squareRefocusInput = squareUrlInput;
    let pendingPhoto = null;
    let toastTimer;

    function clone(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function isPublicSquareUrl(value) {
        try {
            const url = new URL(value);
            const hostname = url.hostname.toLowerCase();
            const allowedDomains = ["squareup.com", "square.link", "square.site"];
            return url.protocol === "https:"
                && !url.username
                && !url.password
                && allowedDomains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
        } catch {
            return false;
        }
    }

    function mergeContent(base, override) {
        if (!override || typeof override !== "object" || Array.isArray(override)) return base;
        Object.entries(override).forEach(([key, value]) => {
            if (value && typeof value === "object" && !Array.isArray(value) && base[key] && typeof base[key] === "object") {
                base[key] = mergeContent(base[key], value);
            } else {
                base[key] = value;
            }
        });
        return base;
    }

    function createTeamMemberId() {
        return `member-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    }

    function normalizeTeamMembers() {
        const staff = state.content.staff || clone(fallbackContent.staff);
        let members = Array.isArray(staff.members) ? staff.members : [];
        const hasLegacyMember = staff.secondary_name || staff.secondary_role || staff.secondary_bio || staff.secondary_visible;
        if (members.length === 0 && hasLegacyMember) {
            members = [{
                id: "member-legacy",
                name: staff.secondary_name || "",
                role: staff.secondary_role || "",
                bio: staff.secondary_bio || "",
                visible: Boolean(staff.secondary_visible),
                photo_url: state.content.images && state.content.images.staff_secondary || ""
            }];
        }
        const usedIds = new Set();
        staff.members = members.slice(0, 12).map((member) => {
            let id = typeof member.id === "string" && /^member-[a-z0-9-]+$/.test(member.id) ? member.id : createTeamMemberId();
            while (usedIds.has(id)) id = createTeamMemberId();
            usedIds.add(id);
            return {
                id,
                name: typeof member.name === "string" ? member.name.slice(0, 100) : "",
                role: typeof member.role === "string" ? member.role.slice(0, 100) : "",
                bio: typeof member.bio === "string" ? member.bio.slice(0, 500) : "",
                visible: Boolean(member.visible),
                photo_url: typeof member.photo_url === "string" ? member.photo_url : ""
            };
        });
        delete staff.secondary_name;
        delete staff.secondary_role;
        delete staff.secondary_bio;
        delete staff.secondary_visible;
        state.content.staff = staff;
    }

    function showToast(message, isError) {
        clearTimeout(toastTimer);
        toast.textContent = message;
        toast.classList.toggle("is-error", Boolean(isError));
        toast.classList.add("is-visible");
        toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3600);
    }

    function headers(authenticated, extras) {
        const result = { apikey: config.publishableKey, Accept: "application/json", ...(extras || {}) };
        if (authenticated && state.accessToken) result.Authorization = `Bearer ${state.accessToken}`;
        return result;
    }

    async function request(path, options) {
        const response = await fetch(`${config.supabaseUrl}${path}`, options);
        let payload = null;
        const text = await response.text();
        if (text) {
            try { payload = JSON.parse(text); } catch { payload = text; }
        }
        if (!response.ok) {
            const message = payload && (payload.message || payload.msg || payload.error_description || payload.error);
            throw new Error(message || `Request failed (${response.status})`);
        }
        return payload;
    }

    function saveSession() {
        if (state.demo) return;
        sessionStorage.setItem("amandaWebsiteSession", JSON.stringify({
            accessToken: state.accessToken,
            refreshToken: state.refreshToken,
            user: state.user
        }));
    }

    function clearSession() {
        sessionStorage.removeItem("amandaWebsiteSession");
        state.accessToken = "";
        state.refreshToken = "";
        state.user = null;
        state.demo = false;
    }

    async function verifyAdmin(userId) {
        const rows = await request(`/rest/v1/site_admins?user_id=eq.${encodeURIComponent(userId)}&select=user_id`, {
            headers: headers(true)
        });
        return Array.isArray(rows) && rows.length === 1;
    }

    async function signIn(email, password) {
        const session = await request("/auth/v1/token?grant_type=password", {
            method: "POST",
            headers: headers(false, { "Content-Type": "application/json" }),
            body: JSON.stringify({ email, password })
        });
        state.accessToken = session.access_token;
        state.refreshToken = session.refresh_token;
        state.user = session.user;
        if (!await verifyAdmin(state.user.id)) {
            clearSession();
            throw new Error("This account has not been approved as a website manager yet.");
        }
        saveSession();
    }

    async function restoreSession() {
        const saved = sessionStorage.getItem("amandaWebsiteSession");
        if (!saved) return false;
        try {
            const parsed = JSON.parse(saved);
            state.accessToken = parsed.accessToken;
            state.refreshToken = parsed.refreshToken;
            const user = await request("/auth/v1/user", { headers: headers(true) });
            if (!user || !await verifyAdmin(user.id)) throw new Error("Session is not authorized");
            state.user = user;
            return true;
        } catch {
            clearSession();
            return false;
        }
    }

    async function loadContent() {
        if (state.demo) {
            const savedPreview = window.AmandaPreviewStore && await window.AmandaPreviewStore.load().catch(() => null);
            state.content = mergeContent(clone(fallbackContent), savedPreview);
            normalizeTeamMembers();
            return;
        }
        const rows = await request(`/rest/v1/site_content?id=eq.${encodeURIComponent(config.contentRowId)}&select=content`, {
            headers: headers(true)
        });
        state.content = mergeContent(clone(fallbackContent), rows[0] && rows[0].content);
        normalizeTeamMembers();
    }

    async function loadTestimonials() {
        if (state.demo) {
            state.testimonials = [];
            return;
        }
        state.testimonials = await request("/rest/v1/testimonials?select=*&order=sort_order.asc,created_at.desc", {
            headers: headers(true)
        });
    }

    async function loadGallery() {
        if (state.demo) {
            state.galleryItems = [];
            return;
        }
        state.galleryItems = await request("/rest/v1/gallery_items?select=*&order=sort_order.asc,case_number.desc", {
            headers: headers(true)
        });
    }

    function populateForm(form, source) {
        Object.entries(source || {}).forEach(([name, value]) => {
            const field = form.elements.namedItem(name);
            if (field && typeof value === "string") field.value = value;
        });
    }

    function formValues(form) {
        const values = {};
        new FormData(form).forEach((value, key) => values[key] = String(value).trim());
        return values;
    }

    function populateChecks(form, source) {
        form.querySelectorAll('input[type="checkbox"][name]').forEach((field) => {
            field.checked = Boolean(source && source[field.name]);
        });
    }

    function teamPhotoSlot(memberId) {
        return `team-${memberId}`;
    }

    function teamMemberFromSlot(slot) {
        if (!slot.startsWith("team-member-")) return null;
        const memberId = slot.slice(5);
        return state.content.staff.members.find((member) => member.id === memberId) || null;
    }

    function setPhotoUrlForSlot(slot, url) {
        const member = teamMemberFromSlot(slot);
        if (member) member.photo_url = url;
        else state.content.images[slot] = url;
    }

    function readTeamMemberCards() {
        return Array.from(document.querySelectorAll("[data-team-member-id]")).map((card) => {
            const id = card.dataset.teamMemberId;
            const current = state.content.staff.members.find((member) => member.id === id);
            return {
                id,
                name: card.querySelector('[data-team-field="name"]').value.trim(),
                role: card.querySelector('[data-team-field="role"]').value.trim(),
                bio: card.querySelector('[data-team-field="bio"]').value.trim(),
                visible: card.querySelector('[data-team-field="visible"]').checked,
                photo_url: current && current.photo_url || ""
            };
        });
    }

    function captureStaffDraft() {
        const form = document.getElementById("staff-form");
        const values = formValues(form);
        state.content.staff = {
            ...state.content.staff,
            primary_name: values.primary_name,
            primary_role: values.primary_role,
            primary_bio: values.primary_bio,
            members: readTeamMemberCards()
        };
        return state.content.staff;
    }

    function renderTeamMembers() {
        const list = document.getElementById("team-member-list");
        list.replaceChildren();
        state.content.staff.members.forEach((member, index) => {
            const slot = teamPhotoSlot(member.id);
            const item = document.createElement("article");
            item.className = "admin-team-member";
            item.dataset.teamMemberId = member.id;
            item.innerHTML = `<div class="admin-staff-profile"><div><div class="admin-team-member-header"><h2>Team member ${index + 1}</h2><button class="admin-mini-button danger" type="button" data-remove-team-member>Remove</button></div><p class="admin-form-note">Keep this profile hidden until the name, credentials, biography, and photo are ready.</p><div class="admin-field-grid"><label>Name and credentials<input data-team-field="name" maxlength="100"></label><label>Professional role<input data-team-field="role" maxlength="100"></label><label class="admin-span-2">Short public biography<textarea data-team-field="bio" rows="4" maxlength="500"></textarea></label></div><label class="admin-check"><input data-team-field="visible" type="checkbox"><span>Show this person on the public staff page</span></label></div><article class="admin-photo-card admin-staff-photo-card" data-photo-card="${slot}"><div class="admin-photo-preview" data-photo-preview="${slot}"><span>Team member photo</span></div><div><h2>Profile photo</h2><p>Upload this before showing the profile.</p><label class="admin-upload">Choose photo<input type="file" accept="image/jpeg,image/png,image/webp" data-photo-input="${slot}"></label></div></article></div>`;
            item.querySelector('[data-team-field="name"]').value = member.name;
            item.querySelector('[data-team-field="role"]').value = member.role;
            item.querySelector('[data-team-field="bio"]').value = member.bio;
            item.querySelector('[data-team-field="visible"]').checked = member.visible;
            const preview = item.querySelector(`[data-photo-preview="${slot}"]`);
            if (member.photo_url) {
                preview.style.backgroundImage = `linear-gradient(rgba(20,16,21,.12), rgba(20,16,21,.28)), url("${String(member.photo_url).replace(/"/g, "%22")}")`;
                preview.querySelector("span").textContent = "Current profile photo";
            }
            list.appendChild(item);
        });
    }

    function renderPhotos() {
        let photoCount = 0;
        ["provider", "spa_path", "medical_path", "office", "staff_banner", "staff_primary"].forEach((slot) => {
            const preview = document.querySelector(`[data-photo-preview="${slot}"]`);
            const url = state.content.images && state.content.images[slot];
            if (url) {
                photoCount += 1;
                preview.style.backgroundImage = `linear-gradient(rgba(20,16,21,.12), rgba(20,16,21,.28)), url("${String(url).replace(/"/g, "%22")}")`;
                preview.querySelector("span").textContent = "Current website photo";
            } else {
                preview.style.backgroundImage = "";
            }
        });
        photoCount += state.content.staff.members.filter((member) => member.photo_url).length;
        document.getElementById("photo-count").textContent = String(photoCount);
    }

    function renderLaunchReview() {
        const form = document.getElementById("launch-form");
        const checks = state.content.launch_checks || {};
        populateChecks(form, checks);
        const completed = form.querySelectorAll('input[type="checkbox"]:checked').length;
        document.getElementById("launch-status").textContent = `${completed} of 6`;
        const note = document.getElementById("launch-reviewed-at");
        note.textContent = checks.reviewed_at && completed === 6
            ? `All items last confirmed ${new Date(checks.reviewed_at).toLocaleDateString()}.`
            : "Complete every confirmation before the website launches.";
    }

    function renderTestimonials() {
        const list = document.getElementById("testimonial-list");
        const empty = document.getElementById("testimonial-empty");
        list.replaceChildren();
        empty.hidden = state.testimonials.length > 0;

        state.testimonials.forEach((testimonial) => {
            const item = document.createElement("article");
            item.className = "admin-testimonial-item";

            const copy = document.createElement("div");
            const quote = document.createElement("blockquote");
            quote.textContent = `“${testimonial.quote}”`;
            const meta = document.createElement("div");
            meta.className = "admin-testimonial-meta";
            const dot = document.createElement("span");
            dot.className = `admin-status-dot${testimonial.published ? " published" : ""}`;
            meta.append(dot, document.createTextNode(`${testimonial.display_name} · ${testimonial.source} · ${testimonial.published ? "Published" : "Draft"}`));
            copy.append(quote, meta);

            const actions = document.createElement("div");
            actions.className = "admin-testimonial-actions";
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "admin-mini-button";
            toggle.textContent = testimonial.published ? "Unpublish" : "Publish";
            toggle.addEventListener("click", () => toggleTestimonial(testimonial));
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "admin-mini-button danger";
            remove.textContent = "Delete";
            remove.addEventListener("click", () => deleteTestimonial(testimonial));
            actions.append(toggle, remove);
            item.append(copy, actions);
            list.appendChild(item);
        });

        document.getElementById("testimonial-count").textContent = String(state.testimonials.filter((item) => item.published).length);
    }

    function galleryResultLabel(item) {
        return `${item.service} · Result ${String(item.case_number).padStart(3, "0")}`;
    }

    function renderGallery() {
        const list = document.getElementById("gallery-list");
        const empty = document.getElementById("gallery-empty");
        list.replaceChildren();
        empty.hidden = state.galleryItems.length > 0;

        state.galleryItems.forEach((galleryItem) => {
            const item = document.createElement("article");
            item.className = "admin-gallery-item";

            const images = document.createElement("div");
            images.className = "admin-gallery-item-images";
            [["Before", galleryItem.before_url], ["After", galleryItem.after_url]].forEach(([label, url]) => {
                const image = document.createElement("div");
                image.style.backgroundImage = `url("${String(url).replace(/"/g, "%22")}")`;
                const badge = document.createElement("span");
                badge.textContent = label;
                image.appendChild(badge);
                images.appendChild(image);
            });

            const copy = document.createElement("div");
            copy.className = "admin-gallery-item-copy";
            const status = document.createElement("span");
            status.textContent = galleryItem.published ? "Published" : "Hidden";
            const title = document.createElement("h2");
            title.textContent = galleryResultLabel(galleryItem);
            const note = document.createElement("p");
            note.textContent = "Authorization confirmation recorded · No patient name stored";
            copy.append(status, title, note);

            const actions = document.createElement("div");
            actions.className = "admin-gallery-item-actions";
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "admin-mini-button";
            toggle.textContent = galleryItem.published ? "Hide" : "Publish";
            toggle.addEventListener("click", () => toggleGalleryItem(galleryItem));
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "admin-mini-button danger";
            remove.textContent = "Delete";
            remove.addEventListener("click", () => deleteGalleryItem(galleryItem));
            actions.append(toggle, remove);

            item.append(images, copy, actions);
            list.appendChild(item);
        });

        document.getElementById("gallery-count").textContent = String(state.galleryItems.filter((item) => item.published).length);
    }

    function renderDashboard() {
        normalizeTeamMembers();
        populateForm(document.getElementById("homepage-form"), state.content.homepage);
        populateForm(document.getElementById("staff-form"), state.content.staff);
        renderTeamMembers();
        populateForm(document.getElementById("contact-form"), {
            ...(state.content.contact || {}),
            square_url: state.content.booking && state.content.booking.square_url || "",
            square_payment_url: state.content.booking && state.content.booking.square_payment_url || ""
        });
        renderPhotos();
        renderGallery();
        renderTestimonials();
        renderLaunchReview();
        const booking = state.content.booking || {};
        document.getElementById("booking-status").textContent = booking.square_url
            ? booking.square_payment_url ? "Booking + pay" : "Booking ready"
            : "Not linked";
        document.getElementById("mode-pill").textContent = state.demo ? "Preview only" : "Connected";
        document.getElementById("preview-notice").hidden = !state.demo;
        document.getElementById("mode-pill").classList.toggle("is-demo", state.demo);
        document.getElementById("admin-identity").textContent = state.demo ? "Local dashboard preview" : state.user.email;
        document.getElementById("signout-button").textContent = state.demo ? "Exit preview" : "Sign out";
    }

    const permissionSections = [["overview","Overview"],["homepage","Welcome page"],["staff","Staff"],["photos","Photos"],["gallery","Gallery"],["testimonials","Testimonials"],["contact","Contact & booking"],["launch","Launch review"],["rewards","Glow Points"],["employees","Employees"]];
    async function loadMyProfile() {
        if (state.demo) { state.profile = { is_owner: true, permissions: {} }; return; }
        const rows = await request(`/rest/v1/profiles?id=eq.${encodeURIComponent(state.user.id)}&select=email,role,is_owner,permissions`, { headers: headers(true) });
        state.profile = rows[0] || { is_owner: false, permissions: {} };
        const perms = state.profile.permissions || {};
        permissionSections.forEach(([key]) => {
            const allowed = state.profile.is_owner || perms[key];
            const btn = document.querySelector(`[data-panel-target="${key}-panel"]`);
            if (btn) btn.hidden = !allowed;
        });
        const acct = document.querySelector('[data-panel-target="account-panel"]');
        if (acct) acct.hidden = false;
        renderEmployeeForm();
        if (state.profile.is_owner || perms.employees) await loadEmployees();
        if (state.profile.is_owner || perms.rewards) await loadRewards();
    }
    function permissionCheckboxes(prefix, values) {
        return permissionSections.map(([key,label]) => `<label class="admin-check"><input type="checkbox" data-perm="${prefix}:${key}" ${values && values[key] ? "checked" : ""}><span>${label}</span></label>`).join("");
    }
    function readPermissions(prefix) {
        const out = {};
        permissionSections.forEach(([key]) => { const el = document.querySelector(`[data-perm="${prefix}:${key}"]`); out[key] = Boolean(el && el.checked); });
        out.overview = true;
        return out;
    }
    function renderEmployeeForm() {
        const box = document.getElementById("employee-permissions");
        if (box) box.innerHTML = permissionCheckboxes("new", { overview:true, photos:true, testimonials:true });
        const temp = document.getElementById("employee-temp");
        if (temp) temp.value = "Elite-" + Math.random().toString(36).slice(2,8);
    }
    async function loadEmployees() {
        const list = document.getElementById("employee-list");
        if (!list || state.demo) return;
        const rows = await request(`/rest/v1/profiles?select=id,email,role,is_owner,permissions&order=created_at`, { headers: headers(true) });
        list.innerHTML = rows.map((row) => `
            <div class="admin-editor-card" style="margin-bottom:12px">
              <strong>${row.email}</strong> <span>${row.is_owner ? "(owner)" : "(employee)"}</span>
              ${row.is_owner ? "" : `<div class="admin-field-grid">${permissionCheckboxes(row.id, row.permissions || {})}</div>
              <div class="admin-form-actions">
                <button class="admin-primary" type="button" data-save-employee="${row.id}">Save what they control</button>
                <button class="admin-secondary" type="button" data-remove-employee="${row.id}">Remove access</button>
              </div>`}
            </div>`).join("");
        list.querySelectorAll("[data-save-employee]").forEach((btn) => btn.addEventListener("click", async () => {
            await request(`/rest/v1/profiles?id=eq.${encodeURIComponent(btn.dataset.saveEmployee)}`, { method:"PATCH", headers: headers(true, {"Content-Type":"application/json", Prefer:"return=minimal"}), body: JSON.stringify({ permissions: readPermissions(btn.dataset.saveEmployee) }) });
            showToast("Employee access updated.");
        }));
        list.querySelectorAll("[data-remove-employee]").forEach((btn) => btn.addEventListener("click", async () => {
            if (!confirm("Remove this employee's access to the Website Manager?")) return;
            await request(`/rest/v1/site_admins?user_id=eq.${encodeURIComponent(btn.dataset.removeEmployee)}`, { method:"DELETE", headers: headers(true) });
            await request(`/rest/v1/profiles?id=eq.${encodeURIComponent(btn.dataset.removeEmployee)}`, { method:"DELETE", headers: headers(true) });
            showToast("Employee access removed.");
            await loadEmployees();
        }));
    }
    async function openDashboard() {
        await Promise.all([loadContent(), loadTestimonials(), loadGallery()]);
        await loadMyProfile();
        loginView.hidden = true;
        dashboardView.hidden = false;
        renderDashboard();
    }

    function switchPanel(panelId) {
        document.querySelectorAll(".admin-panel").forEach((panel) => {
            const active = panel.id === panelId;
            panel.hidden = !active;
            panel.classList.toggle("is-active", active);
        });
        document.querySelectorAll("[data-panel-target]").forEach((button) => button.classList.toggle("is-active", button.dataset.panelTarget === panelId));
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function persistContent(successMessage) {
        if (state.demo) {
            await window.AmandaPreviewStore.save(state.content);
            renderDashboard();
            showToast(`${successMessage} Saved to this local preview only—not the live website.`);
            return;
        }
        await request(`/rest/v1/site_content?id=eq.${encodeURIComponent(config.contentRowId)}`, {
            method: "PATCH",
            headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
            body: JSON.stringify({ content: state.content, updated_at: new Date().toISOString(), updated_by: state.user.id })
        });
        renderDashboard();
        showToast(successMessage);
    }

    async function uploadPhoto(slot, file) {
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
            showToast("Please choose a JPG, PNG, or WebP image.", true);
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            showToast("That photo is larger than 5 MB. Please choose a smaller file.", true);
            return;
        }

        if (slot === "staff_primary" || slot.startsWith("team-member-")) captureStaffDraft();
        const previewUrl = URL.createObjectURL(file);
        document.querySelector(`[data-photo-preview="${slot}"]`).style.backgroundImage = `url("${previewUrl}")`;

        if (state.demo) {
            try {
                const durablePreview = await window.AmandaPreviewStore.photoDataUrl(file);
                setPhotoUrlForSlot(slot, durablePreview);
                await persistContent("Photo updated.");
            } catch (error) {
                showToast(`Could not save the local preview: ${error.message}`, true);
            } finally {
                URL.revokeObjectURL(previewUrl);
            }
            return;
        }

        try {
            showToast("Uploading photo…");
            const extension = file.type.split("/")[1].replace("jpeg", "jpg");
            const objectPath = `${slot}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
            const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
            await request(`/storage/v1/object/${encodeURIComponent(config.marketingBucket)}/${encodedPath}`, {
                method: "POST",
                headers: headers(true, { "Content-Type": file.type, "x-upsert": "false" }),
                body: file
            });
            setPhotoUrlForSlot(slot, `${config.supabaseUrl}/storage/v1/object/public/${config.marketingBucket}/${objectPath}`);
            await persistContent("Photo updated on the website.");
        } catch (error) {
            showToast(error.message, true);
        }
    }

    function updatePhotoWarning() {
        const photoType = new FormData(photoWarningForm).get("photo_type");
        const isPatientPhoto = photoType === "patient";
        patientPhotoConfirmation.hidden = !isPatientPhoto;
        patientPhotoAuthorized.checked = false;
        photoWarningContinue.disabled = !photoType || isPatientPhoto;
    }

    function clearPendingPhoto() {
        if (pendingPhoto && pendingPhoto.input) pendingPhoto.input.value = "";
        pendingPhoto = null;
        photoWarningForm.reset();
        patientPhotoConfirmation.hidden = true;
        photoWarningContinue.disabled = true;
    }

    function closePhotoWarning() {
        photoWarningDialog.close();
        clearPendingPhoto();
    }

    function requestPhotoApproval(input) {
        const file = input.files && input.files[0];
        if (!file) return;
        pendingPhoto = { slot: input.dataset.photoInput, file, input };
        photoWarningForm.reset();
        updatePhotoWarning();
        photoWarningDialog.showModal();
    }

    function encodedStoragePath(path) {
        return path.split("/").map(encodeURIComponent).join("/");
    }

    async function uploadGalleryObject(upload) {
        await request(`/storage/v1/object/${encodeURIComponent(config.marketingBucket)}/${encodedStoragePath(upload.path)}`, {
            method: "POST",
            headers: headers(true, { "Content-Type": upload.contentType, "x-upsert": "false" }),
            body: upload.body
        });
        return `${config.supabaseUrl}/storage/v1/object/public/${config.marketingBucket}/${upload.path}`;
    }

    async function deleteGalleryObject(path) {
        if (!path || state.demo) return;
        try {
            await request(`/storage/v1/object/${encodeURIComponent(config.marketingBucket)}/${encodedStoragePath(path)}`, {
                method: "DELETE",
                headers: headers(true)
            });
        } catch {
            // The public gallery row is already removed, so an orphaned random
            // object is not discoverable through the site. It can be cleaned up later.
        }
    }

    async function toggleGalleryItem(galleryItem) {
        const previous = galleryItem.published;
        galleryItem.published = !previous;
        galleryItem.updated_at = new Date().toISOString();
        if (state.demo) {
            renderGallery();
            showToast(`Gallery result ${galleryItem.published ? "published" : "hidden"} in the preview only.`);
            return;
        }
        try {
            await request(`/rest/v1/gallery_items?id=eq.${encodeURIComponent(galleryItem.id)}`, {
                method: "PATCH",
                headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                body: JSON.stringify({ published: galleryItem.published, updated_at: galleryItem.updated_at })
            });
            renderGallery();
            showToast(galleryItem.published ? "Gallery result published." : "Gallery result hidden from the website.");
        } catch (error) {
            galleryItem.published = previous;
            renderGallery();
            showToast(error.message, true);
        }
    }

    async function deleteGalleryItem(galleryItem) {
        if (!confirm(`Delete ${galleryResultLabel(galleryItem)}?`)) return;
        if (!state.demo) {
            try {
                await request(`/rest/v1/gallery_items?id=eq.${encodeURIComponent(galleryItem.id)}`, {
                    method: "DELETE",
                    headers: headers(true, { Prefer: "return=minimal" })
                });
                await Promise.all([deleteGalleryObject(galleryItem.before_path), deleteGalleryObject(galleryItem.after_path)]);
            } catch (error) {
                showToast(error.message, true);
                return;
            }
        }
        state.galleryItems = state.galleryItems.filter((item) => item !== galleryItem);
        renderGallery();
        showToast(state.demo ? "Gallery result removed from the preview." : "Gallery result deleted.");
    }

    async function toggleTestimonial(testimonial) {
        if (!testimonial.published && !testimonial.permission_confirmed) {
            showToast("Permission must be confirmed before this testimonial can be published.", true);
            return;
        }
        testimonial.published = !testimonial.published;
        testimonial.updated_at = new Date().toISOString();
        if (state.demo) {
            renderTestimonials();
            showToast("Testimonial status changed in the preview only.");
            return;
        }
        try {
            await request(`/rest/v1/testimonials?id=eq.${testimonial.id}`, {
                method: "PATCH",
                headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                body: JSON.stringify({ published: testimonial.published, updated_at: testimonial.updated_at })
            });
            renderTestimonials();
            showToast(testimonial.published ? "Testimonial added to the scrolling bar." : "Testimonial removed from the scrolling bar.");
        } catch (error) {
            testimonial.published = !testimonial.published;
            renderTestimonials();
            showToast(error.message, true);
        }
    }

    async function deleteTestimonial(testimonial) {
        if (!confirm(`Delete the testimonial from ${testimonial.display_name}?`)) return;
        if (!state.demo) {
            try {
                await request(`/rest/v1/testimonials?id=eq.${testimonial.id}`, {
                    method: "DELETE",
                    headers: headers(true, { Prefer: "return=minimal" })
                });
            } catch (error) {
                showToast(error.message, true);
                return;
            }
        }
        state.testimonials = state.testimonials.filter((item) => item !== testimonial);
        renderTestimonials();
        showToast(state.demo ? "Testimonial removed from the preview." : "Testimonial deleted.");
    }

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        loginMessage.textContent = "Signing in…";
        const submit = loginForm.querySelector("button[type=submit]");
        submit.disabled = true;
        try {
            await signIn(document.getElementById("login-email").value.trim(), document.getElementById("login-password").value);
            loginMessage.textContent = "";
            await openDashboard();
        } catch (error) {
            loginMessage.textContent = error.message;
        } finally {
            submit.disabled = false;
        }
    });

    demoButton.addEventListener("click", async () => {
        state.demo = true;
        await openDashboard();
    });

    document.getElementById("forgot-password").addEventListener("click", async () => {
        const email = document.getElementById("login-email").value.trim();
        const message = document.getElementById("login-message");
        if (!email) { message.textContent = "Type your email above first, then tap Forgot your password."; return; }
        try {
            await request("/auth/v1/recover", { method: "POST", headers: headers(false, { "Content-Type": "application/json" }), body: JSON.stringify({ email }) });
            message.textContent = "Check your email for a link to set a new password.";
        } catch (error) { message.textContent = error.message; }
    });

    document.getElementById("password-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const message = document.getElementById("password-message");
        const next = document.getElementById("new-password").value;
        const confirm = document.getElementById("confirm-password").value;
        if (next.length < 8) { message.textContent = "Your password needs at least 8 characters."; return; }
        if (next !== confirm) { message.textContent = "Those passwords do not match. Try again."; return; }
        try {
            await request("/auth/v1/user", { method: "PUT", headers: headers(true, { "Content-Type": "application/json" }), body: JSON.stringify({ password: next }) });
            event.target.reset();
            message.textContent = "Done! Your password is changed. Use the new one next time you sign in.";
            showToast("Password changed.");
        } catch (error) { message.textContent = error.message; }
    });

    document.getElementById("employee-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const message = document.getElementById("employee-message");
        const email = document.getElementById("employee-email").value.trim();
        const temp = document.getElementById("employee-temp").value;
        try {
            const created = await request("/auth/v1/signup", { method:"POST", headers: headers(false, {"Content-Type":"application/json"}), body: JSON.stringify({ email, password: temp }) });
            const userId = created.user ? created.user.id : created.id;
            if (!userId) throw new Error("That email may already have an account. Try removing them first, or use a different email.");
            await request("/rest/v1/profiles", { method:"POST", headers: headers(true, {"Content-Type":"application/json", Prefer:"return=minimal"}), body: JSON.stringify({ id:userId, email, role:"staff", is_owner:false, permissions: readPermissions("new") }) });
            await request("/rest/v1/site_admins", { method:"POST", headers: headers(true, {"Content-Type":"application/json", Prefer:"return=minimal"}), body: JSON.stringify({ user_id:userId }) });
            message.textContent = `Added! Tell them to sign in with ${email} and temporary password ${temp}, then change it in My account.`;
            event.target.reset(); renderEmployeeForm(); await loadEmployees();
        } catch (error) { message.textContent = error.message; }
    });

    document.getElementById("signout-button").addEventListener("click", async () => {
        if (!state.demo && state.accessToken) {
            try { await request("/auth/v1/logout", { method: "POST", headers: headers(true) }); } catch {}
        }
        clearSession();
        dashboardView.hidden = true;
        loginView.hidden = false;
        loginForm.reset();
        loginMessage.textContent = "";
    });

    document.querySelectorAll("[data-panel-target]").forEach((button) => button.addEventListener("click", () => switchPanel(button.dataset.panelTarget)));
    document.querySelectorAll("[data-panel-jump]").forEach((button) => button.addEventListener("click", () => switchPanel(button.dataset.panelJump)));

    function openSquareHelp(input) {
        squareHelpShown = true;
        squareRefocusInput = input || squareUrlInput;
        if (squareRefocusInput) squareRefocusInput.blur();
        squareLinkDialog.showModal();
    }

    function closeSquareHelp(refocus) {
        squareLinkDialog.close();
        if (refocus && squareRefocusInput) window.setTimeout(() => squareRefocusInput.focus(), 0);
    }

    squareInputs.forEach((input) => input.addEventListener("focus", () => {
        if (!squareHelpShown) openSquareHelp(input);
    }));
    document.getElementById("square-link-help").addEventListener("click", () => openSquareHelp(squareUrlInput));
    document.getElementById("square-link-close").addEventListener("click", () => closeSquareHelp(false));
    document.getElementById("square-link-continue").addEventListener("click", () => closeSquareHelp(true));
    squareLinkDialog.addEventListener("cancel", () => { squareHelpShown = true; });

    document.getElementById("homepage-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        state.content.homepage = { ...state.content.homepage, ...formValues(event.currentTarget) };
        try { await persistContent("Welcome page wording saved."); } catch (error) { showToast(error.message, true); }
    });

    document.getElementById("staff-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const staff = captureStaffDraft();
        const incompleteMember = staff.members.find((member) => member.visible && (!member.name || !member.role || !member.bio || !member.photo_url));
        if (incompleteMember) {
            showToast("Add each visible team member's name, role, biography, and portrait before showing the profile publicly.", true);
            return;
        }
        try { await persistContent("Staff details saved."); } catch (error) { showToast(error.message, true); }
    });

    document.getElementById("add-team-member").addEventListener("click", () => {
        captureStaffDraft();
        if (state.content.staff.members.length >= 12) {
            showToast("This dashboard supports up to 12 additional team members.", true);
            return;
        }
        state.content.staff.members.push({ id: createTeamMemberId(), name: "", role: "", bio: "", visible: false, photo_url: "" });
        renderTeamMembers();
        const newest = document.querySelector("#team-member-list [data-team-member-id]:last-child");
        if (newest) {
            newest.scrollIntoView({ behavior: "smooth", block: "center" });
            newest.querySelector('[data-team-field="name"]').focus({ preventScroll: true });
        }
        showToast("New team member added. Complete the profile, upload a photo, then save.");
    });

    document.getElementById("team-member-list").addEventListener("click", (event) => {
        const removeButton = event.target.closest("[data-remove-team-member]");
        if (!removeButton) return;
        const card = removeButton.closest("[data-team-member-id]");
        const name = card.querySelector('[data-team-field="name"]').value.trim() || "this team member";
        if (!window.confirm(`Remove ${name}'s profile? The change will take effect when you save staff details.`)) return;
        captureStaffDraft();
        state.content.staff.members = state.content.staff.members.filter((member) => member.id !== card.dataset.teamMemberId);
        renderTeamMembers();
        showToast("Team member removed from this draft. Save staff details to confirm.");
    });

    document.getElementById("launch-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const fields = ["services_prices", "office_policies", "contact_details", "staff_details", "photo_permissions", "privacy_notice"];
        const launchChecks = {};
        fields.forEach((name) => { launchChecks[name] = event.currentTarget.elements.namedItem(name).checked; });
        launchChecks.reviewed_at = fields.every((name) => launchChecks[name]) ? new Date().toISOString() : "";
        state.content.launch_checks = launchChecks;
        try { await persistContent(fields.every((name) => launchChecks[name]) ? "Launch review completed." : "Launch review progress saved."); } catch (error) { showToast(error.message, true); }
    });

    document.getElementById("contact-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const values = formValues(event.currentTarget);
        if (values.square_url && !isPublicSquareUrl(values.square_url)) {
            showToast("Paste an official public Square booking link. Never enter login information, a dashboard address, or a private key.", true);
            return;
        }
        if (values.square_payment_url && !isPublicSquareUrl(values.square_payment_url)) {
            showToast("Paste an official public Square payment link. Never enter login information, a dashboard address, or a private key.", true);
            return;
        }
        state.content.contact = {
            phone_display: values.phone_display,
            phone_href: values.phone_href,
            address: values.address,
            directions_url: values.directions_url,
            hours_summary: values.hours_summary
        };
        state.content.booking = {
            ...(state.content.booking || {}),
            square_url: values.square_url || "",
            square_payment_url: values.square_payment_url || ""
        };
        try { await persistContent("Contact, booking, and payment details saved."); } catch (error) { showToast(error.message, true); }
    });

    document.addEventListener("change", (event) => {
        const input = event.target.closest("[data-photo-input]");
        if (input) requestPhotoApproval(input);
    });

    photoWarningForm.addEventListener("change", updatePhotoWarning);
    patientPhotoAuthorized.addEventListener("input", updatePhotoWarning);
    document.getElementById("photo-warning-cancel").addEventListener("click", closePhotoWarning);
    document.getElementById("photo-warning-close").addEventListener("click", closePhotoWarning);
    photoWarningDialog.addEventListener("cancel", () => clearPendingPhoto());
    photoWarningForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        updatePhotoWarning();
        if (photoWarningContinue.disabled || !pendingPhoto) return;
        const approvedPhoto = pendingPhoto;
        photoWarningDialog.close();
        pendingPhoto = null;
        photoWarningForm.reset();
        patientPhotoConfirmation.hidden = true;
        photoWarningContinue.disabled = true;
        const portrait = approvedPhoto.slot === "provider" || approvedPhoto.slot === "office" || approvedPhoto.slot === "staff_primary" || approvedPhoto.slot.startsWith("team-member-");
        const card = approvedPhoto.input.closest("[data-photo-card]");
        try {
            const cropped = await window.AmandaPhotoCropper.open(approvedPhoto.file, {
                aspect: portrait ? 4 / 5 : 16 / 9,
                label: card && card.querySelector("h2") ? card.querySelector("h2").textContent : "Website photo"
            });
            if (cropped) await uploadPhoto(approvedPhoto.slot, cropped);
        } catch (error) { showToast(error.message, true); }
        finally { approvedPhoto.input.value = ""; }
    });

    const galleryForm = document.getElementById("gallery-form");
    const galleryPreviewTargets = {
        before_photo: document.getElementById("gallery-before-preview"),
        after_photo: document.getElementById("gallery-after-preview")
    };
    const galleryFiles = { before_photo: null, after_photo: null };

    function clearGalleryForm() {
        Object.values(galleryPreviewTargets).forEach((preview) => {
            if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
            preview.dataset.objectUrl = "";
            preview.style.backgroundImage = "";
            preview.querySelector("small").textContent = preview.id.includes("before") ? "Choose the original photo" : "Choose the result photo";
        });
        galleryForm.reset();
        galleryFiles.before_photo = null;
        galleryFiles.after_photo = null;
        galleryForm.querySelectorAll('input[type="file"]').forEach(input => { input.required = true; });
        galleryForm.hidden = true;
    }

    async function previewGalleryFile(input) {
        const preview = galleryPreviewTargets[input.name];
        const file = input.files && input.files[0];
        if (!preview || !file) return;
        input.value = "";
        let cropped;
        try {
            cropped = await window.AmandaPhotoCropper.open(file, {
                aspect: 4 / 5,
                fixedAspect: true,
                label: input.name === "before_photo" ? "Before photo" : "After photo",
                maxBytes: 20 * 1024 * 1024
            });
        } catch (error) { showToast(error.message, true); }
        input.required = !galleryFiles[input.name];
        if (!cropped) return;
        if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
        galleryFiles[input.name] = cropped;
        input.required = false;
        const objectUrl = URL.createObjectURL(cropped);
        preview.dataset.objectUrl = objectUrl;
        preview.style.backgroundImage = `linear-gradient(rgba(25,19,28,.08), rgba(25,19,28,.16)), url("${objectUrl}")`;
        preview.querySelector("small").textContent = "Ready to review";
    }

    document.getElementById("show-gallery-form").addEventListener("click", () => {
        galleryForm.hidden = false;
        galleryForm.elements.namedItem("service").focus();
    });
    document.getElementById("cancel-gallery").addEventListener("click", clearGalleryForm);
    galleryForm.querySelectorAll('input[type="file"]').forEach((input) => input.addEventListener("change", () => previewGalleryFile(input)));
    galleryForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const formData = new FormData(galleryForm);
        const beforeFile = galleryFiles.before_photo;
        const afterFile = galleryFiles.after_photo;
        const authorizationConfirmed = formData.get("authorization_confirmed") === "on";
        const privacyChecked = formData.get("privacy_checked") === "on";
        if (!beforeFile || !afterFile || !authorizationConfirmed || !privacyChecked) {
            showToast("Choose both photos and complete both required confirmations.", true);
            return;
        }

        const submit = galleryForm.querySelector('button[type="submit"]');
        submit.disabled = true;
        try {
            const service = String(formData.get("service") || "");
            if (!service) throw new Error("Choose a treatment type before saving this result.");
            const published = formData.get("published") === "on";
            const verifiedAt = new Date().toISOString();

            if (state.demo) {
                const nextNumber = state.galleryItems.reduce((largest, item) => Math.max(largest, Number(item.case_number) || 0), 0) + 1;
                state.galleryItems.unshift({
                    id: `demo-gallery-${Date.now()}`,
                    case_number: nextNumber,
                    service,
                    before_url: URL.createObjectURL(beforeFile),
                    after_url: URL.createObjectURL(afterFile),
                    before_path: "",
                    after_path: "",
                    authorization_confirmed: true,
                    privacy_checked: true,
                    authorization_verified_at: verifiedAt,
                    published
                });
                clearGalleryForm();
                renderGallery();
                showToast("Gallery result added to the preview only. Nothing was uploaded.");
                return;
            }

            showToast("Uploading cropped photos…");
            const token = window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
            const beforeUpload = window.AmandaPhotoFiles.galleryUpload(beforeFile, token, "before");
            const beforePath = beforeUpload.path;
            const afterUpload = window.AmandaPhotoFiles.galleryUpload(afterFile, token, "after");
            const afterPath = afterUpload.path;
            const uploadedPaths = [];
            let beforeUrl;
            let afterUrl;
            try {
                beforeUrl = await uploadGalleryObject(beforeUpload);
                uploadedPaths.push(beforePath);
                afterUrl = await uploadGalleryObject(afterUpload);
                uploadedPaths.push(afterPath);
                const rows = await request("/rest/v1/gallery_items", {
                    method: "POST",
                    headers: headers(true, { "Content-Type": "application/json", Prefer: "return=representation" }),
                    body: JSON.stringify({
                        service,
                        before_url: beforeUrl,
                        after_url: afterUrl,
                        before_path: beforePath,
                        after_path: afterPath,
                        authorization_confirmed: true,
                        privacy_checked: true,
                        authorization_verified_at: verifiedAt,
                        authorization_verified_by: state.user.id,
                        published,
                        sort_order: state.galleryItems.length
                    })
                });
                state.galleryItems.unshift(rows[0]);
            } catch (error) {
                await Promise.all(uploadedPaths.map(deleteGalleryObject));
                throw error;
            }

            clearGalleryForm();
            renderGallery();
            showToast(published ? "Gallery result published." : "Gallery result saved but hidden.");
        } catch (error) {
            showToast(error.message, true);
        } finally {
            submit.disabled = false;
        }
    });

    const testimonialForm = document.getElementById("testimonial-form");
    document.getElementById("show-testimonial-form").addEventListener("click", () => {
        testimonialForm.hidden = false;
        testimonialForm.querySelector("textarea").focus();
    });
    document.getElementById("cancel-testimonial").addEventListener("click", () => {
        testimonialForm.reset();
        testimonialForm.hidden = true;
    });
    testimonialForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const data = new FormData(testimonialForm);
        const testimonial = {
            quote: String(data.get("quote") || "").trim(),
            display_name: String(data.get("display_name") || "").trim(),
            source: String(data.get("source") || "Website testimonial"),
            permission_confirmed: data.get("permission_confirmed") === "on",
            published: data.get("published") === "on",
            sort_order: state.testimonials.length
        };
        if (testimonial.published && !testimonial.permission_confirmed) {
            showToast("Confirm written permission before publishing this testimonial.", true);
            return;
        }
        try {
            if (state.demo) {
                testimonial.id = `demo-${Date.now()}`;
                testimonial.created_at = new Date().toISOString();
                state.testimonials.push(testimonial);
            } else {
                const rows = await request("/rest/v1/testimonials", {
                    method: "POST",
                    headers: headers(true, { "Content-Type": "application/json", Prefer: "return=representation" }),
                    body: JSON.stringify(testimonial)
                });
                state.testimonials.push(rows[0]);
            }
            testimonialForm.reset();
            testimonialForm.hidden = true;
            renderTestimonials();
            showToast(state.demo ? "Testimonial added to the preview only." : "Testimonial saved.");
        } catch (error) {
            showToast(error.message, true);
        }
    });

    // Glow Points rewards tab
    state.rewardsMembers = [];
    state.rewardsPackages = [];
    state.rewardsSpecials = [];
    state.rewardsRequests = [];
    state.rewardsBalanceRequests = [];
    state.rewardsCodes = [];

    function rewardsLevel(lifetime) {
        if (lifetime >= 1500) return "Elite";
        if (lifetime >= 500) return "Radiant";
        return "Glow";
    }
    function rewardsMoney(cents) {
        return "$" + (Number(cents || 0) / 100).toFixed(2);
    }
    function rewardsEl(tag, cls, text) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    async function loadRewards() {
        if (state.demo) return;
        const [members, packages, specials, requests, balanceRequests, rewardCodes] = await Promise.all([
            request("/rest/v1/rewards_members?select=*&order=created_at.asc", { headers: headers(true) }),
            request("/rest/v1/prepaid_packages?select=*&order=created_at.desc", { headers: headers(true) }),
            request("/rest/v1/member_specials?select=*&order=created_at.desc", { headers: headers(true) }),
            request("/rest/v1/membership_requests?select=*&order=created_at.desc&limit=50", { headers: headers(true) }),
            request("/rest/v1/balance_requests?select=*&order=created_at.desc&limit=50", { headers: headers(true) }),
            request("/rest/v1/reward_codes?select=*&order=created_at.desc&limit=100", { headers: headers(true) })
        ]);
        state.rewardsMembers = members || [];
        state.rewardsPackages = packages || [];
        state.rewardsSpecials = specials || [];
        state.rewardsRequests = requests || [];
        state.rewardsBalanceRequests = balanceRequests || [];
        state.rewardsCodes = rewardCodes || [];
        renderRewards();
    }
    function fillMemberSelect(select) {
        if (!select) return;
        const current = select.value;
        select.replaceChildren();
        state.rewardsMembers.forEach((m) => {
            const opt = document.createElement("option");
            opt.value = m.id;
            opt.textContent = `${m.display_name} (${m.email}) — ${m.points_balance} pts · ${rewardsMoney(m.balance_cents)} balance`;
            select.appendChild(opt);
        });
        if (current) select.value = current;
    }

    function rewardCodeStatus(row) {
        if (row.status === "active" && new Date(row.expires_at) <= new Date()) return "expired";
        return row.status;
    }
    async function acceptRewardCode(row) {
        return request("/rest/v1/rpc/accept_reward_code", {
            method: "POST", headers: headers(true, { "Content-Type": "application/json" }),
            body: JSON.stringify({ p_code: row.code })
        });
    }
    function rewardCodeRow(row) {
        const member = state.rewardsMembers.find((m) => m.id === row.member_id);
        const who = member ? `${member.display_name} (${member.email})` : "Unknown member";
        const status = rewardCodeStatus(row);
        const el = rewardsEl("div", "admin-form-actions");
        const statusLabel = status === "active" ? "waiting to be accepted"
            : status === "used" ? "added to balance" : status;
        el.appendChild(rewardsEl("span", null,
            `★ ${row.code} — ${rewardsMoney(row.value_cents)} to balance (${row.points_spent} pts) — ${who} — ${statusLabel}` +
            (status === "used" && row.used_at ? ` ${new Date(row.used_at).toLocaleDateString()}` : ` · expires ${new Date(row.expires_at).toLocaleDateString()}`)));
        if (status === "active") {
            const useBtn = rewardsEl("button", "admin-primary", `Accept & add ${rewardsMoney(row.value_cents)} to balance`);
            useBtn.type = "button";
            useBtn.addEventListener("click", async () => {
                if (!confirm(`Accept ${row.code} and add ${rewardsMoney(row.value_cents)} to ${who}'s prepaid balance?`)) return;
                try {
                    const accepted = await acceptRewardCode(row);
                    showToast(`+${rewardsMoney(accepted.value_cents)} added to ${accepted.member_name}'s balance (now ${rewardsMoney(accepted.balance_cents)}).`);
                    const result = document.getElementById("rewards-code-result");
                    if (result) result.replaceChildren();
                    await loadRewards();
                } catch (error) { showToast(error.message, true); }
            });
            el.appendChild(useBtn);
        }
        return el;
    }
    function renderRewardCodes() {
        const box = document.getElementById("rewards-codes-list");
        if (!box) return;
        box.replaceChildren();
        if (!state.rewardsCodes.length) {
            box.appendChild(rewardsEl("p", "admin-form-note", "No reward codes yet. When a member redeems points in their account, their code shows here."));
            return;
        }
        state.rewardsCodes.forEach((row) => box.appendChild(rewardCodeRow(row)));
    }
    function renderMembershipRequests() {
        const box = document.getElementById("rewards-requests-list");
        if (!box) return;
        box.replaceChildren();
        const pending = state.rewardsRequests.filter((r) => r.status === "pending");
        if (!pending.length) {
            box.appendChild(rewardsEl("p", "admin-form-note", "No pending membership requests."));
            return;
        }
        pending.forEach((r) => {
            const member = state.rewardsMembers.find((m) => m.id === r.member_id);
            const who = member ? `${member.display_name} (${member.email})` : "Unknown member";
            const tierLabel = r.tier === "glow" ? "Glow Membership — $99/mo" : "Elite Membership — $179/mo";
            const row = rewardsEl("div", "admin-form-actions");
            row.appendChild(rewardsEl("span", null,
                `★ ${who} — ${tierLabel} — requested ${new Date(r.created_at).toLocaleString()} (pending)`));
            const activate = rewardsEl("button", "admin-primary", "Activate membership");
            activate.type = "button";
            activate.addEventListener("click", async () => {
                try {
                    await request(`/rest/v1/rewards_members?id=eq.${encodeURIComponent(r.member_id)}`, {
                        method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                        body: JSON.stringify({ membership_tier: r.tier, updated_at: new Date().toISOString() })
                    });
                    await request(`/rest/v1/membership_requests?id=eq.${encodeURIComponent(r.id)}`, {
                        method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                        body: JSON.stringify({ status: "active", updated_at: new Date().toISOString() })
                    });
                    showToast("Membership activated.");
                    await loadRewards();
                } catch (error) { showToast(error.message, true); }
            });
            const decline = rewardsEl("button", "admin-mini-button danger", "Decline");
            decline.type = "button";
            decline.addEventListener("click", async () => {
                if (!confirm(`Decline this ${tierLabel} request?`)) return;
                try {
                    await request(`/rest/v1/membership_requests?id=eq.${encodeURIComponent(r.id)}`, {
                        method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                        body: JSON.stringify({ status: "declined", updated_at: new Date().toISOString() })
                    });
                    showToast("Request declined.");
                    await loadRewards();
                } catch (error) { showToast(error.message, true); }
            });
            row.append(activate, decline);
            box.appendChild(row);
        });
    }
    function renderBalanceRequests() {
        const box = document.getElementById("rewards-balance-requests-list");
        if (!box) return;
        box.replaceChildren();
        const pending = state.rewardsBalanceRequests.filter((r) => r.status === "pending");
        if (!pending.length) {
            box.appendChild(rewardsEl("p", "admin-form-note", "No pending balance requests."));
            return;
        }
        pending.forEach((r) => {
            const member = state.rewardsMembers.find((m) => m.id === r.member_id);
            const who = member ? `${member.display_name} (${member.email})` : "Unknown member";
            const row = rewardsEl("div", "admin-form-actions");
            row.appendChild(rewardsEl("span", null,
                `★ ${who} — add ${rewardsMoney(r.amount_cents)} to prepaid balance — requested ${new Date(r.created_at).toLocaleString()} (pending)`));
            const confirmBtn = rewardsEl("button", "admin-primary", `Confirm & credit ${rewardsMoney(r.amount_cents)}`);
            confirmBtn.type = "button";
            confirmBtn.addEventListener("click", async () => {
                try {
                    // Claim the request first so a double-click can't double-credit.
                    const claimed = await request(`/rest/v1/balance_requests?id=eq.${encodeURIComponent(r.id)}&status=eq.pending`, {
                        method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=representation" }),
                        body: JSON.stringify({ status: "confirmed", updated_at: new Date().toISOString() })
                    });
                    if (!claimed || !claimed.length) {
                        showToast("That request was already handled.", true);
                        await loadRewards();
                        return;
                    }
                    try {
                        await request("/rest/v1/balance_ledger", {
                            method: "POST", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                            body: JSON.stringify({ member_id: r.member_id, amount_cents: r.amount_cents, note: "Added online", created_by: state.user.id })
                        });
                    } catch (ledgerError) {
                        // Put it back to pending so it can be retried.
                        await request(`/rest/v1/balance_requests?id=eq.${encodeURIComponent(r.id)}`, {
                            method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                            body: JSON.stringify({ status: "pending", updated_at: new Date().toISOString() })
                        }).catch(() => {});
                        throw ledgerError;
                    }
                    showToast(`Credited ${rewardsMoney(r.amount_cents)} to ${member ? member.display_name : "member"}.`);
                    await loadRewards();
                } catch (error) { showToast(error.message, true); }
            });
            const decline = rewardsEl("button", "admin-mini-button danger", "Decline");
            decline.type = "button";
            decline.addEventListener("click", async () => {
                if (!confirm(`Decline this ${rewardsMoney(r.amount_cents)} balance request?`)) return;
                try {
                    await request(`/rest/v1/balance_requests?id=eq.${encodeURIComponent(r.id)}&status=eq.pending`, {
                        method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                        body: JSON.stringify({ status: "declined", updated_at: new Date().toISOString() })
                    });
                    showToast("Balance request declined.");
                    await loadRewards();
                } catch (error) { showToast(error.message, true); }
            });
            row.append(confirmBtn, decline);
            box.appendChild(row);
        });
    }
    function renderRewards() {
        renderRewardCodes();
        renderMembershipRequests();
        renderBalanceRequests();
        fillMemberSelect(document.getElementById("rewards-points-member"));
        fillMemberSelect(document.getElementById("rewards-package-member"));
        fillMemberSelect(document.getElementById("rewards-balance-member"));
        const list = document.getElementById("rewards-member-list");
        if (!list) return;
        list.replaceChildren();
        if (!state.rewardsMembers.length) {
            list.appendChild(rewardsEl("p", "admin-form-note", "No Glow Points members yet. Patients join free from the ★ Glow Points / Sign In link on the website."));
        }
        state.rewardsMembers.forEach((m) => {
            const card = rewardsEl("div", "admin-editor-card");
            card.style.marginBottom = "12px";
            const head = rewardsEl("div");
            head.append(
                rewardsEl("strong", null, m.display_name),
                rewardsEl("span", null, ` · ${m.email}${m.phone ? " · " + m.phone : ""}`)
            );
            const meta = rewardsEl("p", "admin-form-note",
                `${m.points_balance} points · ${rewardsMoney(m.balance_cents)} prepaid balance · ${m.lifetime_earned} earned all-time · ${rewardsLevel(m.lifetime_earned)} level · ` +
                (m.membership_tier === "none" ? "Free account (no membership)" : m.membership_tier === "glow" ? "Glow Membership $99/mo" : "Elite Membership $179/mo"));
            const tierRow = rewardsEl("div", "admin-field-grid");
            const tierLabel = rewardsEl("label", null, "Membership (optional upgrade)");
            const tierSelect = document.createElement("select");
            [["none", "Free account — no membership"], ["glow", "Glow Membership — $99/mo"], ["elite", "Elite Membership — $179/mo"]].forEach(([v, label]) => {
                const opt = document.createElement("option");
                opt.value = v; opt.textContent = label; opt.selected = m.membership_tier === v;
                tierSelect.appendChild(opt);
            });
            tierLabel.appendChild(tierSelect);
            const tierBtn = rewardsEl("button", "admin-secondary", "Save membership");
            tierBtn.type = "button";
            tierBtn.addEventListener("click", async () => {
                try {
                    await request(`/rest/v1/rewards_members?id=eq.${encodeURIComponent(m.id)}`, {
                        method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                        body: JSON.stringify({ membership_tier: tierSelect.value, updated_at: new Date().toISOString() })
                    });
                    showToast("Membership updated.");
                    await loadRewards();
                } catch (error) { showToast(error.message, true); }
            });
            tierRow.append(tierLabel, tierBtn);
            card.append(head, meta, tierRow);
            const pkgs = state.rewardsPackages.filter((p) => p.member_id === m.id);
            if (pkgs.length) {
                const pkgBox = rewardsEl("div");
                pkgBox.appendChild(rewardsEl("strong", null, "Prepaid packages"));
                pkgs.forEach((p) => {
                    const row = rewardsEl("div", "admin-form-actions");
                    row.appendChild(rewardsEl("span", null,
                        `${p.name}: ${p.total_sessions - p.used_sessions} of ${p.total_sessions} left${p.expires_at ? " · expires " + p.expires_at : ""}`));
                    const useBtn = rewardsEl("button", "admin-mini-button", "Use 1 session");
                    useBtn.type = "button";
                    useBtn.disabled = p.used_sessions >= p.total_sessions;
                    useBtn.addEventListener("click", async () => {
                        try {
                            await request(`/rest/v1/prepaid_packages?id=eq.${encodeURIComponent(p.id)}`, {
                                method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                                body: JSON.stringify({ used_sessions: p.used_sessions + 1, updated_at: new Date().toISOString() })
                            });
                            showToast("Session marked used.");
                            await loadRewards();
                        } catch (error) { showToast(error.message, true); }
                    });
                    const delBtn = rewardsEl("button", "admin-mini-button danger", "Delete");
                    delBtn.type = "button";
                    delBtn.addEventListener("click", async () => {
                        if (!confirm(`Delete package "${p.name}" for ${m.display_name}?`)) return;
                        try {
                            await request(`/rest/v1/prepaid_packages?id=eq.${encodeURIComponent(p.id)}`, { method: "DELETE", headers: headers(true) });
                            showToast("Package deleted.");
                            await loadRewards();
                        } catch (error) { showToast(error.message, true); }
                    });
                    row.append(useBtn, delBtn);
                    pkgBox.appendChild(row);
                });
                card.appendChild(pkgBox);
            }
            list.appendChild(card);
        });
        const specialsList = document.getElementById("rewards-specials-list");
        if (specialsList) {
            specialsList.replaceChildren();
            if (!state.rewardsSpecials.length) {
                specialsList.appendChild(rewardsEl("p", "admin-form-note", "No member specials yet."));
            }
            state.rewardsSpecials.forEach((sp) => {
                const row = rewardsEl("div", "admin-form-actions");
                row.appendChild(rewardsEl("span", null, `${sp.active ? "★" : "☆"} ${sp.title}${sp.description ? " — " + sp.description : ""}`));
                const toggle = rewardsEl("button", "admin-mini-button", sp.active ? "Hide" : "Show");
                toggle.type = "button";
                toggle.addEventListener("click", async () => {
                    try {
                        await request(`/rest/v1/member_specials?id=eq.${encodeURIComponent(sp.id)}`, {
                            method: "PATCH", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                            body: JSON.stringify({ active: !sp.active })
                        });
                        await loadRewards();
                    } catch (error) { showToast(error.message, true); }
                });
                const del = rewardsEl("button", "admin-mini-button danger", "Delete");
                del.type = "button";
                del.addEventListener("click", async () => {
                    if (!confirm(`Delete special "${sp.title}"?`)) return;
                    try {
                        await request(`/rest/v1/member_specials?id=eq.${encodeURIComponent(sp.id)}`, { method: "DELETE", headers: headers(true) });
                        await loadRewards();
                    } catch (error) { showToast(error.message, true); }
                });
                row.append(toggle, del);
                specialsList.appendChild(row);
            });
        }
    }

    const rewardsCodeVerify = document.getElementById("rewards-code-verify");
    if (rewardsCodeVerify) rewardsCodeVerify.addEventListener("click", async () => {
        const input = document.getElementById("rewards-code-search");
        const result = document.getElementById("rewards-code-result");
        const code = (input.value || "").trim().toUpperCase();
        result.replaceChildren();
        if (!code) { showToast("Type the reward code the patient shows you.", true); return; }
        try {
            const rows = await request(`/rest/v1/reward_codes?code=eq.${encodeURIComponent(code)}&select=*`, { headers: headers(true) });
            if (!rows || !rows.length) {
                result.appendChild(rewardsEl("p", "admin-form-note", `No reward code found for "${code}". Check the spelling and try again.`));
                return;
            }
            const row = rows[0];
            const status = rewardCodeStatus(row);
            result.appendChild(rewardsEl("p", "admin-form-note",
                status === "active" ? `✓ Valid — accept it to add ${rewardsMoney(row.value_cents)} to the patient's prepaid balance.`
                : status === "used" ? "✗ This code has already been accepted and added to the balance."
                : "✗ This code has expired."));
            result.appendChild(rewardCodeRow(row));
        } catch (error) { showToast(error.message, true); }
    });
    const rewardsBalanceForm = document.getElementById("rewards-balance-form");
    if (rewardsBalanceForm) rewardsBalanceForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const memberId = document.getElementById("rewards-balance-member").value;
        const dollars = parseFloat(document.getElementById("rewards-balance-amount").value);
        const action = document.getElementById("rewards-balance-action").value;
        const note = document.getElementById("rewards-balance-note").value;
        const member = state.rewardsMembers.find((m) => m.id === memberId);
        const cents = Math.round(dollars * 100);
        if (!member || !isFinite(dollars) || cents < 1 || cents > 1000000) {
            showToast("Pick a member and enter an amount between $0.01 and $10,000.", true);
            return;
        }
        const amount = action === "deduct" ? -cents : cents;
        if (amount < 0 && (member.balance_cents || 0) + amount < 0) {
            showToast(`${member.display_name} only has ${rewardsMoney(member.balance_cents)} prepaid.`, true);
            return;
        }
        try {
            await request("/rest/v1/balance_ledger", {
                method: "POST", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                body: JSON.stringify({ member_id: memberId, amount_cents: amount, note, created_by: state.user.id })
            });
            showToast(amount > 0 ? `Added ${rewardsMoney(cents)} to ${member.display_name}.` : `Deducted ${rewardsMoney(cents)} from ${member.display_name}.`);
            event.target.reset();
            await loadRewards();
        } catch (error) { showToast(error.message, true); }
    });
    const rewardsPointsForm = document.getElementById("rewards-points-form");
    if (rewardsPointsForm) rewardsPointsForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const memberId = document.getElementById("rewards-points-member").value;
        const amount = Math.abs(parseInt(document.getElementById("rewards-points-amount").value, 10) || 0);
        const action = document.getElementById("rewards-points-action").value;
        const note = document.getElementById("rewards-points-note").value;
        const member = state.rewardsMembers.find((m) => m.id === memberId);
        if (!member || !amount) { showToast("Pick a member and enter points.", true); return; }
        const delta = action === "redeem" ? -amount : amount;
        if (delta < 0 && member.points_balance + delta < 0) {
            showToast(`${member.display_name} only has ${member.points_balance} points.`, true);
            return;
        }
        try {
            await request("/rest/v1/points_ledger", {
                method: "POST", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                body: JSON.stringify({ member_id: memberId, delta, note: action === "redeem" ? "Redeemed" : note, created_by: state.user.id })
            });
            showToast(delta > 0 ? `Added ${amount} points.` : `Redeemed ${amount} points.`);
            event.target.reset();
            await loadRewards();
        } catch (error) { showToast(error.message, true); }
    });
    const rewardsPackageForm = document.getElementById("rewards-package-form");
    if (rewardsPackageForm) rewardsPackageForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const memberId = document.getElementById("rewards-package-member").value;
        const name = document.getElementById("rewards-package-name").value.trim();
        const total = parseInt(document.getElementById("rewards-package-total").value, 10) || 0;
        const expires = document.getElementById("rewards-package-expires").value || null;
        if (!memberId || !name || total < 1) { showToast("Pick a member, name the package, and set sessions.", true); return; }
        try {
            await request("/rest/v1/prepaid_packages", {
                method: "POST", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                body: JSON.stringify({ member_id: memberId, name, total_sessions: total, expires_at: expires })
            });
            showToast("Prepaid package added.");
            event.target.reset();
            await loadRewards();
        } catch (error) { showToast(error.message, true); }
    });
    const rewardsSpecialForm = document.getElementById("rewards-special-form");
    if (rewardsSpecialForm) rewardsSpecialForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const title = document.getElementById("rewards-special-title").value.trim();
        const description = document.getElementById("rewards-special-description").value.trim();
        if (!title) { showToast("Give the special a title.", true); return; }
        try {
            await request("/rest/v1/member_specials", {
                method: "POST", headers: headers(true, { "Content-Type": "application/json", Prefer: "return=minimal" }),
                body: JSON.stringify({ title, description, active: true })
            });
            showToast("Member special posted.");
            event.target.reset();
            await loadRewards();
        } catch (error) { showToast(error.message, true); }
    });

    async function start() {
        demoButton.hidden = !isLocalPreview;
        if (isLocalPreview) {
            state.demo = true;
            await openDashboard();
            return;
        }
        if (await restoreSession()) {
            try { await openDashboard(); } catch (error) { clearSession(); loginMessage.textContent = error.message; }
        }
    }

    start();
})();
