    function toggleArea(button) {
      const areaItem = button.closest('.area-item');
      const isOpen = areaItem.classList.toggle('is-open');
      button.textContent = isOpen ? '閉じる' : '解除';
    }