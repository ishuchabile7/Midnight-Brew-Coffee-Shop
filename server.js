require("dotenv").config();

const express = require("express");
const mysql = require("mysql2");
const session = require("express-session");
const cors = require("cors");

const app = express();
const PORT = 3000;

// Middleware
app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        maxAge: 30 * 60 * 1000
    }
}));

// MySQL connection
const db = mysql.createConnection({
    host: "localhost",
    port: 3307,
    user: "root",
    password: process.env.MYSQL_PASSWORD,
    database: "midnight_brew"
});

db.connect((err) => {
    if (err) {
        console.error("MySQL connection failed:", err.message);
        return;
    }

    console.log("MySQL connected successfully!");
});

// Check required configuration
if (
    !process.env.SESSION_SECRET ||
    !process.env.ADMIN_PASSWORD ||
    !process.env.MYSQL_PASSWORD
) {
    console.error("Please configure SESSION_SECRET, ADMIN_PASSWORD and MYSQL_PASSWORD in .env");
}

// Coffee menu prices
const COFFEE_MENU = {
    Espresso: 99,
    Latte: 149,
    Cappuccino: 139,
    Mocha: 169
};

const DELIVERY_CHARGE = 30;

// Home route
app.get("/", (req, res) => {
    res.send("Midnight Brew backend is running!");
});

// Contact form API
app.post("/api/contact", (req, res) => {
    const { name, email, message } = req.body;

    if (!name || !email || !message) {
        return res.status(400).json({
            success: false,
            message: "Please fill in all fields."
        });
    }

    const sql = `
        INSERT INTO contact_messages (name, email, message)
        VALUES (?, ?, ?)
    `;

    db.query(sql, [name, email, message], (err) => {
        if (err) {
            console.error("Contact error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Could not save your message."
            });
        }

        res.status(201).json({
            success: true,
            message: "Your message has been saved successfully!"
        });
    });
});

// Table booking API
app.post("/api/bookings", (req, res) => {
    const {
        customer_name,
        email,
        booking_date,
        booking_time,
        guests
    } = req.body;

    if (
        !customer_name ||
        !email ||
        !booking_date ||
        !booking_time ||
        guests === undefined ||
        !Number.isInteger(Number(guests)) ||
        Number(guests) < 1
    ) {
        return res.status(400).json({
            success: false,
            message: "Please fill in all booking details."
        });
    }

    const sql = `
        INSERT INTO table_bookings
        (customer_name, email, booking_date, booking_time, guests)
        VALUES (?, ?, ?, ?, ?)
    `;

    db.query(
        sql,
        [customer_name, email, booking_date, booking_time, Number(guests)],
        (err) => {
            if (err) {
                console.error("Booking error:", err.message);
                return res.status(500).json({
                    success: false,
                    message: "Could not save your booking."
                });
            }

            res.status(201).json({
                success: true,
                message: "Table booking saved successfully!"
            });
        }
    );
});

// Create coffee order API
app.post("/api/orders", async (req, res) => {
    const {
        customer_name,
        mobile,
        email,
        delivery_address,
        latitude,
        longitude,
        items,
        payment_method
    } = req.body;

    if (
        typeof customer_name !== "string" || !customer_name.trim() ||
        typeof mobile !== "string" || !/^[0-9]{10}$/.test(mobile.trim()) ||
        typeof delivery_address !== "string" || !delivery_address.trim() ||
        !Array.isArray(items) || items.length === 0 ||
        !["COD", "RAZORPAY_TEST"].includes(payment_method)
    ) {
        return res.status(400).json({
            success: false,
            message: "Please enter valid customer, delivery, item and payment details."
        });
    }

    if (
        (latitude !== null && latitude !== undefined &&
            (typeof latitude !== "number" || latitude < -90 || latitude > 90)) ||
        (longitude !== null && longitude !== undefined &&
            (typeof longitude !== "number" || longitude < -180 || longitude > 180))
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid map location."
        });
    }

    const orderItems = [];
    let subtotal = 0;

    for (const item of items) {
        const coffeeName = item.coffee_name;
        const quantity = Number(item.quantity);

        if (
            !Object.prototype.hasOwnProperty.call(COFFEE_MENU, coffeeName) ||
            !Number.isInteger(quantity) ||
            quantity < 1 ||
            quantity > 20
        ) {
            return res.status(400).json({
                success: false,
                message: "One or more coffee items or quantities are invalid."
            });
        }

        const price = COFFEE_MENU[coffeeName];
        const itemTotal = price * quantity;
        subtotal += itemTotal;

        orderItems.push({
            coffee_name: coffeeName,
            price,
            quantity,
            item_total: itemTotal
        });
    }

    const totalAmount = subtotal + DELIVERY_CHARGE;
    const paymentStatus = "Pending";

    try {
        const connection = db.promise();

        await connection.query("START TRANSACTION");

        const [orderResult] = await connection.query(
            `INSERT INTO orders
            (customer_name, mobile, email, delivery_address, latitude, longitude,
             subtotal, delivery_charge, total_amount, payment_method, payment_status, order_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                customer_name.trim(),
                mobile.trim(),
                email ? String(email).trim() : null,
                delivery_address.trim(),
                latitude ?? null,
                longitude ?? null,
                subtotal,
                DELIVERY_CHARGE,
                totalAmount,
                payment_method,
                paymentStatus,
                "Placed"
            ]
        );

        const orderId = orderResult.insertId;

        const itemValues = orderItems.map(item => [
            orderId,
            item.coffee_name,
            item.price,
            item.quantity,
            item.item_total
        ]);

        await connection.query(
            `INSERT INTO order_items
            (order_id, coffee_name, price, quantity, item_total)
            VALUES ?`,
            [itemValues]
        );

        await connection.query("COMMIT");

        res.status(201).json({
            success: true,
            message: "Your order has been placed successfully!",
            order_id: orderId,
            subtotal,
            delivery_charge: DELIVERY_CHARGE,
            total_amount: totalAmount,
            payment_status: paymentStatus,
            order_status: "Placed"
        });

    } catch (err) {
        try {
            await db.promise().query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Order rollback error:", rollbackError.message);
        }

        console.error("Order error:", err.message);

        res.status(500).json({
            success: false,
            message: "Could not place your order. Please try again."
        });
    }
});

// Admin authentication middleware
function requireAdmin(req, res, next) {
    if (req.session && req.session.isAdmin === true) {
        return next();
    }

    return res.status(401).json({
        success: false,
        message: "Please log in as admin first."
    });
}

// Admin login API
app.post("/api/admin/login", (req, res, next) => {
    const { username, password } = req.body;

    const adminUsername = process.env.ADMIN_USERNAME || "admin";
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminPassword || !process.env.SESSION_SECRET) {
        return res.status(500).json({
            success: false,
            message: "Admin configuration is missing."
        });
    }

    if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        username !== adminUsername ||
        password !== adminPassword
    ) {
        return res.status(401).json({
            success: false,
            message: "Invalid username or password."
        });
    }

    req.session.regenerate((err) => {
        if (err) {
            return next(err);
        }

        req.session.isAdmin = true;

        req.session.save((saveErr) => {
            if (saveErr) {
                return next(saveErr);
            }

            res.json({
                success: true,
                message: "Admin login successful!"
            });
        });
    });
});

// Check admin session
app.get("/api/admin/session", requireAdmin, (req, res) => {
    res.json({
        success: true,
        message: "Admin session is active."
    });
});

// View contact messages - admin only
app.get("/api/admin/contacts", requireAdmin, (req, res) => {
    const sql = `
        SELECT id, name, email, message, created_at
        FROM contact_messages
        ORDER BY id DESC
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Contacts error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Could not load contact messages."
            });
        }

        res.json(results);
    });
});

// View table bookings - admin only
app.get("/api/admin/bookings", requireAdmin, (req, res) => {
    const sql = `
        SELECT id, customer_name, email,
               booking_date, booking_time, guests, created_at
        FROM table_bookings
        ORDER BY id DESC
    `;

    db.query(sql, (err, results) => {
        if (err) {
            console.error("Bookings error:", err.message);
            return res.status(500).json({
                success: false,
                message: "Could not load table bookings."
            });
        }

        res.json(results);
    });
});

// View all coffee orders - admin only
app.get("/api/admin/orders", requireAdmin, async (req, res) => {
    try {
        const [orders] = await db.promise().query(
            "SELECT * FROM orders ORDER BY id DESC"
        );

        const [items] = await db.promise().query(
            "SELECT * FROM order_items ORDER BY id ASC"
        );

        const result = orders.map(order => ({
            ...order,
            items: items.filter(item => item.order_id === order.id)
        }));

        res.json(result);

    } catch (err) {
        console.error("Admin orders error:", err.message);

        res.status(500).json({
            success: false,
            message: "Could not load customer orders."
        });
    }
});

// Update order status - admin only
app.patch("/api/admin/orders/:id", requireAdmin, (req, res) => {
    const orderId = Number(req.params.id);
    const { order_status, payment_status } = req.body;

    const allowedOrderStatuses = [
        "Placed",
        "Confirmed",
        "Preparing",
        "Out for Delivery",
        "Delivered",
        "Cancelled"
    ];

    const allowedPaymentStatuses = [
        "Pending",
        "Paid",
        "Failed",
        "Refunded"
    ];

    if (!Number.isInteger(orderId) || orderId < 1) {
        return res.status(400).json({
            success: false,
            message: "Invalid order ID."
        });
    }

    if (
        !allowedOrderStatuses.includes(order_status) ||
        !allowedPaymentStatuses.includes(payment_status)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid order or payment status."
        });
    }

    db.query(
        "UPDATE orders SET order_status = ?, payment_status = ? WHERE id = ?",
        [order_status, payment_status, orderId],
        (err, result) => {
            if (err) {
                console.error("Update order error:", err.message);

                return res.status(500).json({
                    success: false,
                    message: "Could not update order."
                });
            }

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Order not found."
                });
            }

            res.json({
                success: true,
                message: "Order updated successfully."
            });
        }
    );
});

// Admin logout API
app.post("/api/admin/logout", requireAdmin, (req, res, next) => {
    req.session.destroy((err) => {
        if (err) {
            return next(err);
        }

        res.clearCookie("connect.sid", {
            httpOnly: true,
            sameSite: "lax",
            secure: false
        });

        res.json({
            success: true,
            message: "Logged out successfully."
        });
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});