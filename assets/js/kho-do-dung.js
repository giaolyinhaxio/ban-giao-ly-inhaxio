"use strict";

const KhoDoDung = (() => {
    const el = id => document.getElementById(id);
    const page = el("page-kho-do-dung");
    const content = el("kho-content");
    const loginMessage = el("kho-login-message");
    const body = el("kho-body");
    const status = el("kho-status");
    const search = el("kho-search");
    const addButton = el("kho-add");
    const actionsHeading = el("kho-actions-heading");
    const dialog = el("kho-dialog");
    const form = el("kho-form");
    const title = el("kho-dialog-title");
    const error = el("kho-error");
    const saveButton = el("kho-save");
    const unitSelect = el("kho-unit-select");
    const unitInput = el("kho-unit-input");
    const customUnit = el("kho-custom-unit");
    const unitListButton = el("kho-unit-list");
    const unitLabel = el("kho-unit-label");

    let rows = [];
    let editing = null;
    let epoch = 0;
    let saving = false;

    const isAdmin = () => state.user?.role === "admin";

    function normalize(value) {
        return String(value || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/gi, "d")
            .toLowerCase()
            .trim();
    }

    function groupKey(value) {
        return String(value || "")
            .normalize("NFC")
            .trim()
            .replace(/\s+/g, " ")
            .toLocaleLowerCase("vi");
    }

    async function api(action, id = null, data = {}, version = null) {
        const token = await cloudToken();

        if (!token) {
            throw Error("Vui lòng đăng nhập lại để sử dụng kho đồ dùng.");
        }

        return cloudFetch(
            "/rest/v1/rpc/giaoly_inventory_api",
            {
                p_action: action,
                p_id: id,
                p_data: data,
                p_version: version
            },
            token
        );
    }

    function addCell(tr, value, className = "", tag = "td") {
        const cell = document.createElement(tag);
        cell.className = className;
        cell.textContent = value;
        tr.append(cell);
        return cell;
    }

    function renderRows() {
        const admin = isAdmin();
        addButton.hidden = !admin;
        actionsHeading.hidden = !admin;

        const query = normalize(search.value);
        const groups = new Map();

        for (const row of rows) {
            const key = groupKey(row.item_name);

            if (!groups.has(key)) {
                groups.set(key, {
                    name: row.item_name,
                    number: groups.size + 1,
                    rows: []
                });
            }

            groups.get(key).rows.push(row);
        }

        body.replaceChildren();

        let visibleRows = 0;
        let visibleGroups = 0;

        for (const group of groups.values()) {
            const filtered = group.rows.filter(row =>
                normalize(
                    `${row.item_name} ${row.variant} ${row.unit} ${row.notes}`
                ).includes(query)
            );

            if (!filtered.length) continue;

            const color = visibleGroups % 2 === 0
                ? "kho-group-blue"
                : "kho-group-purple";

            visibleGroups++;

            filtered.forEach((row, index) => {
                const tr = document.createElement("tr");
                tr.className = color;

                if (index === 0) {
                    tr.classList.add("kho-group-start");

                    const numberCell = addCell(
                        tr, group.number, "kho-group-number"
                    );
                    numberCell.rowSpan = filtered.length;

                    const nameCell = addCell(
                        tr, group.name, "kho-group-name", "th"
                    );
                    nameCell.rowSpan = filtered.length;
                    nameCell.scope = "row";
                }

                addCell(tr, row.variant || "—", "kho-variant");
                addCell(tr, row.unit || "—", "kho-unit");
                addCell(
                    tr,
                    row.quantity === null
                        ? "—"
                        : Number(row.quantity).toLocaleString("vi-VN"),
                    "kho-quantity"
                );
                addCell(tr, row.notes || "", "kho-notes");

                if (admin) {
                    const cell = addCell(tr, "", "kho-row-actions");
                    const button = document.createElement("button");
                    button.type = "button";
                    button.className = "kho-edit-button";
                    button.textContent = "Sửa";
                    button.setAttribute(
                        "aria-label",
                        `Sửa ${row.item_name} ${row.variant}`
                    );
                    button.addEventListener("click", () => openForm(row));
                    cell.append(button);
                }

                body.append(tr);
                visibleRows++;
            });
        }

        status.textContent = visibleRows
            ? ""
            : rows.length
                ? "Không tìm thấy đồ dùng phù hợp."
                : "Kho chưa có đồ dùng.";

        status.hidden = !status.textContent;
    }

    async function load() {
        const current = ++epoch;
        const userId = state.user?.id;

        rows = [];
        body.replaceChildren();

        if (!userId || page.hidden) return;

        status.hidden = false;
        status.textContent = "Đang tải danh sách…";
        addButton.hidden = !isAdmin();
        actionsHeading.hidden = !isAdmin();

        try {
            const incoming = await api("LIST");

            if (
                current !== epoch ||
                state.user?.id !== userId ||
                page.hidden
            ) return;

            if (!Array.isArray(incoming)) {
                throw Error("Dữ liệu kho trả về không hợp lệ.");
            }

            rows = incoming;
            renderRows();
        } catch (err) {
            if (current === epoch && state.user?.id === userId) {
                status.textContent = `Không tải được kho: ${err.message}`;
            }
        }
    }

    function changeUnit(focus = false) {
        const other = unitSelect.value === "__other__";

        unitSelect.hidden = other;
        customUnit.hidden = !other;
        unitInput.disabled = !other;
        unitInput.required = other;
        unitLabel.htmlFor = other ? unitInput.id : unitSelect.id;

        if (focus) {
            (other ? unitInput : unitSelect).focus();
        }
    }

    function openForm(row = null) {
        if (!isAdmin() || saving) return;

        editing = row ? { ...row } : null;
        form.reset();
        error.hidden = true;

        title.textContent = row ? "Chỉnh sửa đồ dùng" : "Thêm đồ dùng";
        form.elements.item_name.value = row?.item_name || "";
        form.elements.variant.value = row?.variant || "";
        form.elements.quantity.value = row?.quantity ?? "";
        form.elements.notes.value = row?.notes || "";

        const unit = row?.unit || "";
        const standard = [...unitSelect.options].some(
            option => option.value === unit && unit !== "__other__"
        );

        unitSelect.value = standard ? unit : "__other__";
        unitInput.value = standard ? "" : unit;
        changeUnit();

        dialog.showModal();
        form.elements.item_name.focus();
    }

    function routeTo(path) {
        epoch++;
        rows = [];
        body.replaceChildren();
        status.textContent = "";

        if (dialog.open) dialog.close();

        loginMessage.hidden = !!state.user;
        content.hidden = !state.user;
        addButton.hidden = !isAdmin();
        actionsHeading.hidden = !isAdmin();

        if (path === "kho-do-dung" && state.user) load();
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (saving) return;

        error.hidden = true;

        const showError = message => {
            error.textContent = message;
            error.hidden = false;
        };

        if (!isAdmin()) {
            showError("Chỉ quản trị viên được thêm hoặc sửa đồ dùng.");
            return;
        }

        const itemName = form.elements.item_name.value.trim();
        const unit = unitSelect.value === "__other__"
            ? unitInput.value.trim()
            : unitSelect.value;
        const rawQuantity = form.elements.quantity.value.trim();
        const quantity = rawQuantity === "" ? null : Number(rawQuantity);

        if (!itemName) {
            showError("Vui lòng nhập tên đồ dùng.");
            return;
        }

        if (unitSelect.value === "__other__" && !unit) {
            showError("Vui lòng nhập đơn vị.");
            unitInput.focus();
            return;
        }

        if (
            quantity !== null &&
            (!Number.isInteger(quantity) ||
                quantity < 0 ||
                quantity > 2147483647)
        ) {
            showError("Số lượng phải là số nguyên từ 0 đến 2147483647.");
            return;
        }

        const currentUser = state.user.id;
        const currentEpoch = epoch;
        const draft = {
            item_name: itemName,
            variant: form.elements.variant.value.trim(),
            unit,
            quantity,
            notes: form.elements.notes.value.trim()
        };

        saving = true;
        saveButton.disabled = true;
        saveButton.textContent = "Đang lưu…";

        try {
            await api(
                "SAVE",
                editing?.id ?? null,
                draft,
                editing?.version ?? null
            );

            if (
                state.user?.id !== currentUser ||
                currentEpoch !== epoch ||
                page.hidden
            ) return;

            dialog.close();
            notify("Đã lưu đồ dùng.");
            await load();
        } catch (err) {
            if (
                state.user?.id === currentUser &&
                currentEpoch === epoch &&
                dialog.open
            ) {
                showError(err.message);
            }
        } finally {
            saving = false;
            saveButton.disabled = false;
            saveButton.textContent = "Lưu đồ dùng";
        }
    });

    dialog.addEventListener("close", () => {
        editing = null;
        form.reset();
        error.hidden = true;
        changeUnit();
    });

    unitSelect.addEventListener("change", () => changeUnit(true));

    unitListButton.addEventListener("click", () => {
        unitSelect.value = "";
        changeUnit(true);
    });

    search.addEventListener("input", renderRows);
    addButton.addEventListener("click", () => openForm());

    changeUnit();

    return { route: routeTo };
})();