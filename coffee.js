const menuBtn = document.querySelector(".menu-btn");
const navLinks = document.querySelector(".nav-links");

menuBtn.addEventListener("click", () => {
    navLinks.classList.toggle("active");
})

// Testimonial Slider 

const reviews = document.querySelectorAll(".review");
let current=0;

function changeReview() {
    reviews[current].classList.remove("active");
    current = (current + 1) % reviews.length;
    reviews[current].classList.add("active");
}

setInterval(changeReview,3000);

//Counter animation

const counters = document.querySelectorAll(".counter");

const animateCounter = () => {
    counters.forEach(counter => {
        const target = +counter.dataset.target;
        let count = 0;
        const increment = target / 100;
        
        const update = () => {
            count += increment;

            if(count < target){
                counter.innerText = Math.ceil(count);
                requestAnimationFrame(update);
            }
            else{
                counter.innerText = target;
            }
        };

        update();
    });
};

window.addEventListener("load",animateCounter);


const contactForm = document.getElementById("contactForm");

if (contactForm) {
    contactForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const formData = new FormData(contactForm);

        const contactData = {
            name: formData.get("name"),
            email: formData.get("email"),
            message: formData.get("message")
        };

        try {
            const response = await fetch("http://localhost:3000/api/contact", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(contactData)
            });

            const result = await response.json();

            if (response.ok) {
                alert("Message sent successfully!");
                contactForm.reset();
            } else {
                alert(result.message || "Could not send your message.");
            }
        } catch (error) {
            console.error("Contact form error:", error);
            alert("Unable to connect to the server. Please try again.");
        }
    });
}


/* ===== Book Table Popup Open and Close ===== */

const bookTableBtn = document.getElementById("bookTableBtn");
const bookingModal = document.getElementById("bookingModal");
const closeBooking = document.getElementById("closeBooking");

if (bookTableBtn && bookingModal && closeBooking) {

    // Open popup
    bookTableBtn.addEventListener("click", function (event) {
        event.preventDefault();
        bookingModal.style.display = "flex";
    });

    // Close popup using X
    closeBooking.addEventListener("click", function () {
        bookingModal.style.display = "none";
    });

    // Close popup by clicking outside the form
    bookingModal.addEventListener("click", function (event) {
        if (event.target === bookingModal) {
            bookingModal.style.display = "none";
        }
    });
}



/* ===== Save Table Booking to MySQL ===== */

const bookingForm = document.getElementById("bookingForm");

if (bookingForm) {
    bookingForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const formData = new FormData(bookingForm);

        const bookingData = {
            customer_name: formData.get("customer_name"),
            email: formData.get("email"),
            booking_date: formData.get("booking_date"),
            booking_time: formData.get("booking_time"),
            guests: Number(formData.get("guests"))
        };

        try {
            const response = await fetch(
                "http://localhost:3000/api/bookings",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(bookingData)
                }
            );

            const result = await response.json();

            if (response.ok) {
                alert("Table booked successfully!");

                bookingForm.reset();
                bookingModal.style.display = "none";
            } else {
                alert(result.message || "Booking failed.");
            }
        } catch (error) {
            console.error("Booking error:", error);
            alert("Unable to connect to the server. Please try again.");
        }
    });
}

/* ===== Order Now Popup Open and Close ===== */

const orderNowBtn = document.getElementById("orderNowBtn");
const orderModal = document.getElementById("orderModal");
const closeOrder = document.getElementById("closeOrder");

if (orderNowBtn && orderModal && closeOrder) {

    // Open Order Popup
    orderNowBtn.addEventListener("click", function (event) {
        event.preventDefault();
        orderModal.style.display = "flex";
    });

    // Close Popup
    closeOrder.addEventListener("click", function () {
        orderModal.style.display = "none";
    });

    // Close Popup by clicking outside
    orderModal.addEventListener("click", function (event) {
        if (event.target === orderModal) {
            orderModal.style.display = "none";
        }
    });
}


/* ===== Save Customer Order to MySQL ===== */

const orderForm = document.getElementById("orderForm");

if (orderForm) {
    orderForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const formData = new FormData(orderForm);

        const orderData = {
            customer_name: formData.get("customer_name"),
            mobile: formData.get("mobile"),
            email: formData.get("email"),
            delivery_address: formData.get("delivery_address"),
items: [
    {
        coffee_name: formData.get("coffee_name"),
        quantity: Number(formData.get("quantity"))
    }
],

            payment_method: "COD"
        };

        try {
            const response = await fetch(
                "http://localhost:3000/api/orders",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(orderData)
                }
            );

            const result = await response.json();

            if (response.ok) {
                alert(
                    "Order placed successfully!\n" +
                    "Order ID: " + result.order_id +
                    "\nTotal Amount: ₹" + result.total_amount
                );

                orderForm.reset();
                orderModal.style.display = "none";

            } else {
                alert(result.message || result.error || "Order failed.");
            }

        } catch (error) {
            console.error("Order error:", error);
            alert("Unable to connect to the server. Please try again.");
        }
    });
}