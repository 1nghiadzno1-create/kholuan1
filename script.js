import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getDatabase, ref, get, set, update } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyD-oPRRgeGfR3WrbjR7pUTpnbjNpU20Wa0",
    authDomain: "posmini-701b0.firebaseapp.com",
    databaseURL: "https://posmini-701b0-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "posmini-701b0",
    storageBucket: "posmini-701b0.appspot.com",
    messagingSenderId: "1066807592145",
    appId: "1:1066807592145:web:a3583ca77c288d82f431f0"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

let revenueChartInstance = null;
let salesChartInstance = null;

async function loadDashboard() {
    try {
        const orderSnap = await get(ref(db, "orders"));
        let totalRevenue = 0;
        let dailyRevenue = {};
        let productSales = {}; // { "Tên món": số lượng }

        if (orderSnap.exists()) {
            const orders = orderSnap.val();
            for (let id in orders) {
                let order = orders[id];
                if (order.status !== "da_nhan_tien") continue;

                // 1. Tính doanh thu
                let orderTotal = order.rawTotal || (parseFloat(order.total?.toString().replace(/,/g, '')) || 0);
                totalRevenue += orderTotal;
                
                let date = order.date || "Không rõ";
                dailyRevenue[date] = (dailyRevenue[date] || 0) + orderTotal;

                // 2. Tính số lượng bán chạy
                if (order.items) {
                    for (let itemId in order.items) {
                        let item = order.items[itemId];
                        productSales[item.name] = (productSales[item.name] || 0) + item.qty;
                    }
                }
            }
        }
        
        document.getElementById("totalRevenue").innerText = totalRevenue.toLocaleString();

        // VẼ BIỂU ĐỒ DOANH THU
        const ctxRev = document.getElementById('revenueChart').getContext('2d');
        if (revenueChartInstance) revenueChartInstance.destroy();
        revenueChartInstance = new Chart(ctxRev, {
            type: 'line',
            data: {
                labels: Object.keys(dailyRevenue),
                datasets: [{ label: 'Doanh thu', data: Object.values(dailyRevenue), borderColor: '#38bdf8', tension: 0.3, fill: true, backgroundColor: 'rgba(56, 189, 248, 0.1)' }]
            },
            options: { responsive: true, maintainAspectRatio: false }
        });

        // VẼ BIỂU ĐỒ BÁN CHẠY
        const ctxSales = document.getElementById('topProductsChart').getContext('2d');
        if (salesChartInstance) salesChartInstance.destroy();
        
        // Sắp xếp lấy top 5 bán chạy nhất
        let sortedSales = Object.entries(productSales).sort((a, b) => b[1] - a[1]).slice(0, 5);
        
        salesChartInstance = new Chart(ctxSales, {
            type: 'bar',
            data: {
                labels: sortedSales.map(s => s[0]),
                datasets: [{
                    label: 'Số lượng bán ra',
                    data: sortedSales.map(s => s[1]),
                    backgroundColor: ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6']
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y' } // Xoay ngang biểu đồ cho dễ nhìn
        });

        // LOAD BẢNG KHO HÀNG
        const productSnap = await get(ref(db, "products"));
        const tbody = document.querySelector("#productTable tbody");
        tbody.innerHTML = ""; 

        if (productSnap.exists()) {
            const products = productSnap.val();
            for (let id in products) {
                let p = products[id];
                let stock = p.stock || 0;
                tbody.innerHTML += `
                    <tr>
                        <td>${id}</td>
                        <td><strong>${p.name || '---'}</strong></td>
                        <td>${(p.price || 0).toLocaleString()} đ</td>
                        <td style="${stock < 5 ? 'color:red; font-weight:bold' : ''}">${stock}</td>
                    </tr>`;
            }
        }

        // LOAD BẢNG KHÁCH HÀNG (AI)
        const customerSnap = await get(ref(db, "customers"));
        const custTbody = document.querySelector("#customerTable tbody");
        if (custTbody) custTbody.innerHTML = "";

        if (customerSnap.exists()) {
            const customers = customerSnap.val();
            
            // Tính số lượng đơn hàng cho mỗi khách hàng
            let customerOrderCounts = {};
            if (orderSnap.exists()) {
                const orders = orderSnap.val();
                for (let id in orders) {
                    let order = orders[id];
                    if (order.status !== "da_nhan_tien") continue;
                    if (order.customerId) {
                        customerOrderCounts[order.customerId] = (customerOrderCounts[order.customerId] || 0) + 1;
                    }
                }
            }

            // Chuyển object thành mảng để sắp xếp
            let customerList = [];
            for (let id in customers) {
                let totalSpent = customers[id].totalSpent || 0;
                let orderCount = customerOrderCounts[id] || 0;
                customerList.push({ id, totalSpent, orderCount });
            }

            // Sắp xếp top chi tiêu từ cao xuống thấp
            customerList.sort((a, b) => b.totalSpent - a.totalSpent);

            for (let cust of customerList) {
                let isVIP = cust.totalSpent >= 1000000;
                let rankBadge = isVIP ? `<span style="background:#e74c3c; color:white; padding:4px 10px; border-radius:12px; font-size:12px; font-weight:bold;">VIP</span>` : `Thường`;
                
                if (custTbody) {
                    custTbody.innerHTML += `
                        <tr>
                            <td><strong>${cust.id}</strong></td>
                            <td style="color:#10b981; font-weight:bold">${cust.totalSpent.toLocaleString()} đ</td>
                            <td>${cust.orderCount} đơn</td>
                            <td>${rankBadge}</td>
                        </tr>`;
                }
            }
        }

        // LOAD CẤU HÌNH VOUCHER
        const voucherSnap = await get(ref(db, "settings/voucher"));
        if (voucherSnap.exists()) {
            const vData = voucherSnap.val();
            document.getElementById('vCode').value = vData.code || "";
            document.getElementById('vMinSpent').value = vData.minSpent || "";
            document.getElementById('vPercent').value = vData.discountPercent || "";
            document.getElementById('vMaxDiscount').value = vData.maxDiscount || "";
        }

    } catch (e) { console.error(e); }
}

// Chức năng lưu sản phẩm
document.getElementById('btnSaveProduct').addEventListener('click', async () => {
    const id = document.getElementById('pId').value.trim();
    const name = document.getElementById('pName').value.trim();
    const price = Number(document.getElementById('pPrice').value);
    const stock = Number(document.getElementById('pStock').value);

    if (!id || !name || price <= 0) return alert("Nhập đủ thông tin!");

    await set(ref(db, 'products/' + id), { name, price, stock });
    alert("Thành công!");
    location.reload(); 
});

// Chức năng lưu cấu hình Voucher
const btnSaveVoucher = document.getElementById('btnSaveVoucher');
if (btnSaveVoucher) {
    btnSaveVoucher.addEventListener('click', async () => {
        const code = document.getElementById('vCode').value.trim();
        const minSpent = Number(document.getElementById('vMinSpent').value);
        const discountPercent = Number(document.getElementById('vPercent').value);
        const maxDiscount = Number(document.getElementById('vMaxDiscount').value);

        if (!code || minSpent < 0 || discountPercent <= 0 || maxDiscount <= 0) {
            return alert("Vui lòng nhập đầy đủ thông tin cấu hình hợp lệ!");
        }

        await set(ref(db, 'settings/voucher'), {
            code,
            minSpent,
            discountPercent,
            maxDiscount
        });
        alert("Đã lưu cấu hình Voucher thành công!");
    });
}

// Chức năng xóa toàn bộ lịch sử đơn hàng
const btnClearHistory = document.getElementById('btnClearHistory');
if (btnClearHistory) {
    btnClearHistory.addEventListener('click', async () => {
        const passwordInput = document.getElementById('adminPassword').value;
        if (passwordInput !== 'nghiamap') {
            return alert("❌ Mật khẩu không chính xác!");
        }

        const confirmReset = confirm("⚠️ BẠN CÓ CHẮC CHẮN MUỐN XÓA TOÀN BỘ LỊCH SỬ DOANH THU?\nHành động này sẽ:\n- Xóa toàn bộ đơn hàng (lịch sử doanh thu) trong cơ sở dữ liệu.\n- Reset Order ID về 1.\n(Thông tin tích lũy chi tiêu của khách hàng sẽ được giữ nguyên).\nHành động này không thể hoàn tác!");

        if (!confirmReset) return;

        try {
            // 1. Xóa orders
            await set(ref(db, 'orders'), null);
            
            // 2. Reset currentOrderId về 1
            await set(ref(db, 'currentOrderId'), 1);

            alert("✅ Đã xóa toàn bộ lịch sử doanh thu và reset Order ID thành công!");
            location.reload();
        } catch (e) {
            console.error(e);
            alert("❌ Có lỗi xảy ra trong quá trình xóa dữ liệu!");
        }
    });
}

loadDashboard();