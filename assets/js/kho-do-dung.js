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
    let busy = false;
    let loading = false;
    let loadError = "";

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

    function setStatus(message) {
        status.textContent = message;
        status.hidden = !message;
    }

    function showError(message) {
        error.textContent = message;
        error.hidden = false;
    }

    function addCell(tr, value, className = "", tag = "td") {
        const cell = document.createElement(tag);
        cell.className = className;
        cell.textContent = value;
        tr.append(cell);
        return cell;
    }

    function makeButton(text, label, action, disabled = false, extra = "") {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `kho-tool-button ${extra}`.trim();
        button.textContent = text;
        button.title = label;
        button.setAttribute("aria-label", label);
        button.disabled = busy || loading || disabled;
        button.addEventListener("click", action);
        return button;
    }

    function getGroups() {
        const map = new Map();

        for (const row of rows) {
            const key = groupKey(row.item_name);

            if (!map.has(key)) {
                map.set(key, {
                    key,
                    name: row.item_name,
                    rows: []
                });
            }

            map.get(key).rows.push(row);
        }

        return [...map.values()];
    }

    function renderRows() {
        const admin = isAdmin();
        const query = normalize(search.value);
        const groups = getGroups();

        addButton.hidden = !admin;
        addButton.disabled = busy || loading;
        actionsHeading.hidden = !admin;
        body.replaceChildren();

        let visibleRows = 0;
        let visibleGroups = 0;

        groups.forEach((group, groupIndex) => {
            const filtered = group.rows.filter(row =>
                normalize(
                    `${row.item_name} ${row.variant} ${row.unit} ${row.notes}`
                ).includes(query)
            );

            if (!filtered.length) return;

            const color = visibleGroups++ % 2 === 0
                ? "kho-group-blue"
                : "kho-group-purple";

            filtered.forEach((row, index) => {
                const tr = document.createElement("tr");
                tr.className = color;

                if (index === 0) {
                    tr.classList.add("kho-group-start");

                    const numberCell = addCell(
                        tr, groupIndex + 1, "kho-group-number"
                    );
                    numberCell.rowSpan = filtered.length;

                    const nameCell = addCell(
                        tr, "", "kho-group-name", "th"
                    );
                    nameCell.rowSpan = filtered.length;
                    nameCell.scope = "row";

                    const name = document.createElement("span");
                    name.textContent = group.name;
                    nameCell.append(name);

                    if (admin) {
                        const tools = document.createElement("div");
                        tools.className = "kho-group-tools";

                        tools.append(
                            makeButton(
                                "＋ Phân loại",
                                `Thêm phân loại vào ${group.name}`,
                                () => openForm(null, group)
                            ),
                            makeButton(
                                "↑",
                                query ? "Xóa nội dung tìm kiếm để di chuyển" : "Đưa nhóm lên",
                                () => moveGroup(group.key, -1),
                                !!query || groupIndex === 0
                            ),
                            makeButton(
                                "↓",
                                query ? "Xóa nội dung tìm kiếm để di chuyển" : "Đưa nhóm xuống",
                                () => moveGroup(group.key, 1),
                                !!query || groupIndex === groups.length - 1
                            )
                        );

                        nameCell.append(tools);
                    }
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
                    const tools = document.createElement("div");
                    tools.className = "kho-row-tools";
                    const rowIndex = group.rows.findIndex(item => item.id === row.id);
                    const rowLabel = `${row.item_name} · ${row.variant || "Không phân loại"}`;

                    const editButton = makeButton(
                        "",
                        `Sửa ${rowLabel}`,
                        () => openForm(row),
                        false,
                        "kho-edit-icon"
                    );

                    const pencil = document.createElementNS(
                        "http://www.w3.org/2000/svg",
                        "svg"
                    );
                    pencil.setAttribute("viewBox", "0 0 24 24");
                    pencil.setAttribute("width", "20");
                    pencil.setAttribute("height", "20");
                    pencil.setAttribute("fill", "none");
                    pencil.setAttribute("stroke", "currentColor");
                    pencil.setAttribute("stroke-width", "1.8");
                    pencil.setAttribute("stroke-linecap", "round");
                    pencil.setAttribute("stroke-linejoin", "round");
                    pencil.setAttribute("aria-hidden", "true");

                    const pencilPath = document.createElementNS(
                        "http://www.w3.org/2000/svg",
                        "path"
                    );
                    pencilPath.setAttribute(
                        "d",
                        "M16 3l5 5L8 21H3v-5L16 3z M13 6l5 5"
                    );
                    pencil.append(pencilPath);
                    editButton.append(pencil);

                    tools.append(
                        makeButton(
                            "↑",
                            query ? "Xóa nội dung tìm kiếm để di chuyển" : `Đưa ${rowLabel} lên`,
                            () => moveRow(row.id, -1),
                            !!query || rowIndex === 0,
                            "kho-move-up"
                        ),
                        makeButton(
                            "↓",
                            query ? "Xóa nội dung tìm kiếm để di chuyển" : `Đưa ${rowLabel} xuống`,
                            () => moveRow(row.id, 1),
                            !!query || rowIndex === group.rows.length - 1,
                            "kho-move-down"
                        ),
                        editButton,
                        makeButton(
                            "×",
                            `Xóa ${rowLabel}`,
                            () => deleteRow(row),
                            false,
                            "kho-delete-button"
                        )
                    );

                    cell.append(tools);
                }

                body.append(tr);
                visibleRows++;
            });
        });

        if (loading) {
            setStatus("Đang tải danh sách…");
        } else if (loadError) {
            setStatus(loadError);
        } else {
            setStatus(
                visibleRows
                    ? ""
                    : rows.length
                        ? "Không tìm thấy đồ dùng phù hợp."
                        : "Kho chưa có đồ dùng."
            );
        }
    }

    async function load() {
        const current = ++epoch;
        const userId = state.user?.id;

        rows = [];
        loadError = "";
        loading = true;
        renderRows();

        if (!userId || page.hidden) {
            loading = false;
            return;
        }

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
        } catch (err) {
            if (current === epoch && state.user?.id === userId) {
                loadError = `Không tải được kho: ${err.message}`;
            }
        } finally {
            if (current === epoch && state.user?.id === userId) {
                loading = false;
                renderRows();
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

        if (focus) (other ? unitInput : unitSelect).focus();
    }

    function openForm(row = null, group = null) {
        if (!isAdmin() || busy || loading) return;

        editing = row ? { ...row } : null;
        form.reset();
        error.hidden = true;

        title.textContent = row
            ? "Chỉnh sửa đồ dùng"
            : group
                ? "Thêm phân loại"
                : "Thêm đồ dùng";

        form.elements.item_name.value = row?.item_name || group?.name || "";
        form.elements.item_name.readOnly = !!group;
        form.elements.variant.value = row?.variant || "";
        form.elements.quantity.value = row?.quantity ?? "";
        form.elements.notes.value = row?.notes || "";

        const unit = row?.unit || group?.rows[0]?.unit || "";
        const standard = [...unitSelect.options].some(
            option => option.value === unit && unit !== "__other__"
        );

        unitSelect.value = standard ? unit : "__other__";
        unitInput.value = standard ? "" : unit;
        changeUnit();

        dialog.showModal();

        (group ? form.elements.variant : form.elements.item_name).focus();
    }

    async function mutate(action, id, data, version, message, fromForm = false) {
        if (!isAdmin() || busy || loading) return;

        const userId = state.user.id;
        const currentEpoch = epoch;
        busy = true;
        saveButton.disabled = true;
        saveButton.textContent = "Đang xử lý…";
        renderRows();

        try {
            await api(action, id, data, version);

            if (
                state.user?.id !== userId ||
                currentEpoch !== epoch ||
                page.hidden
            ) return;

            if (fromForm && dialog.open) dialog.close();
            notify(message);
            await load();
        } catch (err) {
            if (
                state.user?.id !== userId ||
                currentEpoch !== epoch ||
                page.hidden
            ) return;

            if (fromForm && dialog.open) {
                showError(err.message);
            } else {
                notify(err.message);
                await load();
            }
        } finally {
            busy = false;
            saveButton.disabled = false;
            saveButton.textContent = "Lưu đồ dùng";

            if (!page.hidden && state.user) renderRows();
        }
    }

    function deleteRow(row) {
        if (!isAdmin() || busy || loading) return;

        const label = `${row.item_name} · ${row.variant || "Không phân loại"}`;
        const accepted = window.confirm(
            `Xóa dòng "${label}"?\n\nThao tác này không thể hoàn tác trên app.`
        );

        if (!accepted) return;

        mutate("DELETE", row.id, {}, row.version, "Đã xóa đồ dùng.");
    }

    function saveOrder(groups) {
        const ids = groups.flatMap(group => group.rows.map(row => row.id));
        const expected = rows.map(row => ({
            id: row.id,
            version: row.version
        }));

        mutate(
            "ORDER",
            null,
            { ids, expected },
            null,
            "Đã lưu thứ tự."
        );
    }

    function moveGroup(key, direction) {
        if (!isAdmin() || busy || loading || normalize(search.value)) return;

        const groups = getGroups();
        const index = groups.findIndex(group => group.key === key);
        const target = index + direction;

        if (index < 0 || target < 0 || target >= groups.length) return;

        [groups[index], groups[target]] = [groups[target], groups[index]];
        saveOrder(groups);
    }

    function moveRow(id, direction) {
        if (!isAdmin() || busy || loading || normalize(search.value)) return;

        const groups = getGroups();
        const group = groups.find(item => item.rows.some(row => row.id === id));
        if (!group) return;

        const index = group.rows.findIndex(row => row.id === id);
        const target = index + direction;

        if (target < 0 || target >= group.rows.length) return;

        [group.rows[index], group.rows[target]] =
            [group.rows[target], group.rows[index]];

        saveOrder(groups);
    }

    function routeTo(path) {
        epoch++;
        rows = [];
        loading = false;
        loadError = "";
        body.replaceChildren();
        setStatus("");

        if (dialog.open) dialog.close();

        loginMessage.hidden = !!state.user;
        content.hidden = !state.user;
        addButton.hidden = !isAdmin();
        actionsHeading.hidden = !isAdmin();

        if (path === "kho-do-dung" && state.user) load();
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy || loading) return;

        error.hidden = true;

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

        await mutate(
            "SAVE",
            editing?.id ?? null,
            {
                item_name: itemName,
                variant: form.elements.variant.value.trim(),
                unit,
                quantity,
                notes: form.elements.notes.value.trim()
            },
            editing?.version ?? null,
            "Đã lưu đồ dùng.",
            true
        );
    });

    dialog.addEventListener("cancel", event => {
        if (busy) event.preventDefault();
    });

    dialog.addEventListener("click", event => {
        if (busy && event.target.closest("[data-close-dialog]")) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);

    dialog.addEventListener("close", () => {
        editing = null;
        form.reset();
        form.elements.item_name.readOnly = false;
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