const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#primary-navigation');

if (menuButton && navigation) {
    const setMenuOpen = (isOpen) => {
        menuButton.setAttribute('aria-expanded', String(isOpen));
        menuButton.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
        navigation.classList.toggle('is-open', isOpen);
    };

    menuButton.addEventListener('click', () => {
        setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true');
    });

    navigation.addEventListener('click', (event) => {
        if (event.target.closest('a')) setMenuOpen(false);
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            setMenuOpen(false);
            menuButton.focus();
        }
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 900) setMenuOpen(false);
    });
}

document.querySelectorAll('[data-video-slider]').forEach((slider) => {
    const slides = Array.from(slider.querySelectorAll('[data-video-slide]'));
    const dotsContainer = slider.querySelector('[data-video-dots]');
    const status = slider.querySelector('[data-video-status]');
    const previousButton = slider.querySelector('[data-video-prev]');
    const nextButton = slider.querySelector('[data-video-next]');

    if (!slides.length || !dotsContainer || !previousButton || !nextButton) return;

    let activeIndex = slides.findIndex((slide) => slide.classList.contains('is-active'));
    if (activeIndex < 0) activeIndex = 0;

    const dots = slides.map((_, index) => {
        const dot = document.createElement('button');
        dot.className = 'video-dot';
        dot.type = 'button';
        dot.setAttribute('aria-label', `Show video ${index + 1}`);
        dot.addEventListener('click', () => showSlide(index));
        dotsContainer.append(dot);
        return dot;
    });

    function showSlide(index) {
        slides[activeIndex].querySelector('video')?.pause();
        activeIndex = (index + slides.length) % slides.length;

        slides.forEach((slide, slideIndex) => {
            const isActive = slideIndex === activeIndex;
            slide.hidden = !isActive;
            slide.classList.toggle('is-active', isActive);
            dots[slideIndex].setAttribute('aria-current', String(isActive));
        });

        const activeVideo = slides[activeIndex].querySelector('video');
        if (activeVideo) {
            activeVideo.muted = true;
            activeVideo.play().catch(() => {
                // Browsers may block autoplay; the visible video controls remain available.
            });
        }

        if (status) status.textContent = `Video ${activeIndex + 1} of ${slides.length}`;
    }

    previousButton.addEventListener('click', () => showSlide(activeIndex - 1));
    nextButton.addEventListener('click', () => showSlide(activeIndex + 1));
    slider.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            showSlide(activeIndex - 1);
        } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            showSlide(activeIndex + 1);
        }
    });

    showSlide(activeIndex);
});
