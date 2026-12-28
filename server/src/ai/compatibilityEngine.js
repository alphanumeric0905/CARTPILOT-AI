// Deterministic rule-based Product Compatibility Engine.
// Never hallucinates specs; evaluates structured product.compat & product.specs attributes.

export function checkBasketCompatibility(products = [], allCatalogProducts = []) {
  const issues = [];
  const checksPassed = [];
  const suggestions = [];

  const byCat = {};
  for (const p of products) {
    if (!p) continue;
    if (!byCat[p.category]) byCat[p.category] = [];
    byCat[p.category].push(p);
  }

  const laptops = byCat.laptops || [];
  const monitors = byCat.monitors || [];
  const keyboards = byCat.keyboards || [];
  const mice = byCat.mice || [];
  const webcams = byCat.webcams || [];
  const docks = byCat.docks || [];
  const audio = byCat.audio || [];
  const accessories = byCat.accessories || [];

  const findSuggestion = (predicate, label) => {
    const match = allCatalogProducts.find((c) => c.active && c.stock > 0 && predicate(c));
    if (match) {
      suggestions.push({
        label,
        productId: match.id,
        productName: match.name,
        price: match.price,
        category: match.category,
      });
    }
  };

  // 1. Laptop <-> Monitor connectivity
  for (const laptop of laptops) {
    const lapOut = laptop.compat?.videoOut || laptop.specs?.videoOut || [];
    for (const monitor of monitors) {
      const monIn = monitor.compat?.inputs || monitor.specs?.inputs || [];
      const shared = lapOut.filter((p) => monIn.includes(p));
      const dockBridge = docks.some(
        (d) =>
          (d.compat?.videoOut || []).some((v) => monIn.includes(v)) &&
          ((d.compat?.upstream === 'usbC' && (laptop.compat?.usbCCount || 0) > 0) ||
            d.compat?.upstream === 'usbA')
      );

      if (shared.length > 0) {
        checksPassed.push(
          `${laptop.brand} laptop connects directly to ${monitor.brand} ${monitor.specs?.sizeInch || ''}" monitor via ${shared
            .join(' / ')
            .toUpperCase()}.`
        );
        if (shared.includes('usbC') && (monitor.compat?.usbCPowerW || 0) > 0) {
          const monW = monitor.compat.usbCPowerW;
          const lapW = laptop.compat?.chargerWatt || laptop.specs?.chargerWatt || 65;
          if (monW >= lapW && laptop.compat?.usbCPdSupported) {
            checksPassed.push(
              `Monitor USB-C delivers ${monW}W PD — enough to single-cable charge the ${laptop.brand} laptop (${lapW}W required).`
            );
          } else if (laptop.compat?.usbCPdSupported) {
            issues.push({
              severity: 'preference_note',
              code: 'MONITOR_PD_LOWER',
              title: 'Monitor USB-C charging is lower than laptop max wattage',
              detail: `${monitor.name} supplies ${monW}W over USB-C while ${laptop.name} ships with a ${lapW}W adapter. Use the laptop's original charger during heavy workloads.`,
              productIds: [laptop.id, monitor.id],
            });
          }
        }
      } else if (dockBridge) {
        checksPassed.push(
          `Docking station bridges video output from ${laptop.name} to ${monitor.name}.`
        );
      } else {
        issues.push({
          severity: 'hard_incompatibility',
          code: 'VIDEO_PORT_MISMATCH',
          title: 'Laptop and monitor video ports do not match directly',
          detail: `${laptop.name} outputs [${lapOut.join(', ') || 'none'}], while ${monitor.name} accepts [${monIn.join(', ') || 'none'}]. Add a compatible USB-C hub or pick a monitor with HDMI.`,
          productIds: [laptop.id, monitor.id],
        });
        findSuggestion(
          (c) => c.category === 'docks' && (c.compat?.videoOut || []).includes('hdmi'),
          'Add USB-C HDMI Hub'
        );
      }

      // Check 4K monitor bandwidth note
      if ((monitor.compat?.resolutionTier || 1) >= 3 && !laptop.compat?.thunderbolt && !lapOut.includes('usbC')) {
        issues.push({
          severity: 'warning_needs_adapter',
          code: '4K_REFRESH_NOTE',
          title: 'Verify HDMI cable version for full 4K 60Hz output',
          detail: `${laptop.name} lacks Thunderbolt/USB-C video out; use an HDMI 2.0+ cable to drive ${monitor.name} at full 4K 60Hz.`,
          productIds: [laptop.id, monitor.id],
        });
      }
    }
  }

  // 2. Laptop <-> Docking Station compatibility & PD wattage
  for (const laptop of laptops) {
    for (const dock of docks) {
      const upstream = dock.compat?.upstream;
      const lapHasUsbC = (laptop.compat?.usbCCount || 0) > 0;
      const lapUsbCPd = Boolean(laptop.compat?.usbCPdSupported);
      const lapW = laptop.compat?.chargerWatt || laptop.specs?.chargerWatt || 65;
      const dockW = dock.compat?.maxPdW || 0;

      if (upstream === 'usbC' && !lapHasUsbC) {
        issues.push({
          severity: 'hard_incompatibility',
          code: 'DOCK_UPSTREAM_MISMATCH',
          title: 'Docking station requires a USB-C port',
          detail: `${dock.name} requires a USB-C host port, which ${laptop.name} does not expose.`,
          productIds: [laptop.id, dock.id],
        });
      } else if (upstream === 'usbC' && !lapUsbCPd && dockW > 0) {
        issues.push({
          severity: 'warning_needs_adapter',
          code: 'DOCK_NO_LAPTOP_PD',
          title: 'Laptop does not support USB-C charging through the dock',
          detail: `${laptop.name}'s USB-C port does not accept Power Delivery. Data/USB ports may work, but keep the laptop's original power brick plugged in.`,
          productIds: [laptop.id, dock.id],
        });
      } else if (upstream === 'usbA' && monitors.length > 0) {
        issues.push({
          severity: 'warning_needs_adapter',
          code: 'USB_A_HUB_NO_VIDEO',
          title: 'USB-A hub is data-only (no HDMI/DisplayPort output)',
          detail: `${dock.name} expands USB-A ports only. Connect monitors directly to your laptop HDMI port.`,
          productIds: [dock.id],
        });
      } else if (upstream === 'usbC' && lapUsbCPd) {
        if (dockW >= lapW) {
          checksPassed.push(
            `${dock.name} delivers up to ${dockW}W PD, safely powering ${laptop.name} (${lapW}W).`
          );
        } else if (dockW > 0 && dockW < lapW) {
          issues.push({
            severity: 'warning_needs_adapter',
            code: 'DOCK_UNDERPOWERED',
            title: 'Dock charging wattage is below laptop requirement',
            detail: `${dock.name} provides ${dockW}W PD, whereas ${laptop.name} expects ${lapW}W under full load. Expect slower charging or keep the OEM brick connected for heavy gaming/rendering.`,
            productIds: [laptop.id, dock.id],
          });
        }
      }
    }
  }

  // 3. Charger wattage vs Laptop requirement
  const chargers = accessories.filter((a) => a.compat?.type === 'charger');
  for (const laptop of laptops) {
    const lapW = laptop.compat?.chargerWatt || laptop.specs?.chargerWatt || 65;
    for (const charger of chargers) {
      const chW = charger.compat?.wattage || charger.specs?.wattage || 0;
      if (!laptop.compat?.usbCPdSupported && charger.compat?.connector === 'usbC') {
        issues.push({
          severity: 'hard_incompatibility',
          code: 'CHARGER_NO_PD',
          title: 'USB-C GaN charger cannot charge this laptop',
          detail: `${laptop.name} uses a proprietary barrel charger and does not support USB-C Power Delivery from ${charger.name}.`,
          productIds: [laptop.id, charger.id],
        });
        findSuggestion(
          (c) => c.category === 'laptops' && c.compat?.usbCPdSupported,
          'Switch to a USB-C PD laptop'
        );
      } else if (chW < lapW) {
        issues.push({
          severity: 'warning_needs_adapter',
          code: 'CHARGER_UNDERWATT',
          title: 'Charger wattage is lower than laptop rating',
          detail: `${charger.name} outputs ${chW}W, while ${laptop.name} requires ${lapW}W. Use a 100W+ charger or keep the OEM adapter.`,
          productIds: [laptop.id, charger.id],
        });
        if (lapW <= 100) {
          findSuggestion(
            (c) => c.compat?.type === 'charger' && (c.compat?.wattage || 0) >= lapW,
            `Upgrade to ${lapW}W GaN charger`
          );
        }
      } else {
        checksPassed.push(
          `${charger.name} (${chW}W) safely supports ${laptop.name} (${lapW}W).`
        );
      }
    }
  }

  // 4. Webcam interface & Monitor/Dock USB-A port budget check
  let availableUsbA = 0;
  let availableUsbC = 0;
  if (laptops.length > 0) {
    availableUsbA += laptops[0].compat?.usbACount || 2;
    availableUsbC += laptops[0].compat?.usbCCount || 1;
  } else {
    // External desktop / WFH peripherals assume typical PC/laptop with 3 USB-A + 1 USB-C
    availableUsbA = 3;
    availableUsbC = 1;
  }
  for (const dock of docks) {
    availableUsbA += dock.compat?.addedUsbAPorts || 0;
  }

  let requiredUsbA = 0;
  let requiredUsbC = 0;
  for (const p of [...keyboards, ...mice, ...webcams, ...audio]) {
    if (p.compat?.usesUsbAPort) requiredUsbA += p.compat.usesUsbAPort;
    if (p.compat?.connector === 'usbC' && !p.compat?.wireless) requiredUsbC += 1;
  }

  if (requiredUsbA > availableUsbA) {
    issues.push({
      severity: 'warning_needs_adapter',
      code: 'USB_A_PORT_SHORTAGE',
      title: `USB-A port shortage (${requiredUsbA} needed, ${availableUsbA} available)`,
      detail: `Your wired peripherals need ${requiredUsbA} USB-A ports, exceeding the ${availableUsbA} available port(s). Add a USB hub or switch to Bluetooth wireless peripherals.`,
      productIds: [...keyboards, ...mice, ...webcams, ...audio]
        .filter((p) => p.compat?.usesUsbAPort)
        .map((p) => p.id),
    });
    findSuggestion((c) => c.category === 'docks' && (c.compat?.addedUsbAPorts || 0) >= 3, 'Add USB Hub');
  } else if (products.length > 1) {
    checksPassed.push(
      `USB port budget healthy (${requiredUsbA} USB-A used / ${availableUsbA} available).`
    );
  }

  if (laptops.length > 0 && requiredUsbC > availableUsbC && docks.length === 0) {
    issues.push({
      severity: 'warning_needs_adapter',
      code: 'USB_C_PORT_SHORTAGE',
      title: 'Limited USB-C ports on selected laptop',
      detail: `Selected USB-C accessories (${requiredUsbC}) exceed the laptop's ${availableUsbC} free USB-C port(s). Consider a USB-C dock or a webcam with USB-A adapter.`,
      productIds: webcams.filter((w) => w.compat?.connector === 'usbC').map((w) => w.id),
    });
    findSuggestion((c) => c.category === 'docks' && c.compat?.upstream === 'usbC', 'Add USB-C Multiport Hub');
  }

  // 5. Webcam interface check for standalone WFH/desktop note
  for (const cam of webcams) {
    if (cam.compat?.connector === 'usbC' && laptops.length > 0 && (laptops[0].compat?.usbCCount || 0) === 0) {
      issues.push({
        severity: 'hard_incompatibility',
        code: 'WEBCAM_USBC_MISSING',
        title: 'Webcam requires USB-C port',
        detail: `${cam.name} connects over USB-C, which ${laptops[0].name} does not have.`,
        productIds: [cam.id, laptops[0].id],
      });
    } else if (cam.compat?.alternateConnector === 'usbC') {
      checksPassed.push(`${cam.name} includes a USB-A to USB-C adapter for flexible connectivity.`);
    }
  }

  // 6. Monitor <-> Docking station compatibility
  for (const dock of docks) {
    for (const monitor of monitors) {
      const dockOut = dock.compat?.videoOut || [];
      const monIn = monitor.compat?.inputs || [];
      if (dockOut.length > 0 && !dockOut.some((v) => monIn.includes(v))) {
        issues.push({
          severity: 'warning_needs_adapter',
          code: 'DOCK_MONITOR_PORT_MISMATCH',
          title: 'Dock video output needs a cable adapter for this monitor',
          detail: `${dock.name} outputs [${dockOut.join(', ')}], while ${monitor.name} accepts [${monIn.join(', ')}].`,
          productIds: [dock.id, monitor.id],
        });
      }
      if ((monitor.compat?.resolutionTier || 1) > (dock.compat?.maxResolutionTier || 0) && dockOut.length > 0) {
        issues.push({
          severity: 'warning_needs_adapter',
          code: 'DOCK_RESOLUTION_CAP',
          title: 'Dock may cap monitor resolution',
          detail: `${dock.name} may not sustain the full native resolution of ${monitor.name}.`,
          productIds: [dock.id, monitor.id],
        });
      }
    }
  }

  // 7. Missing component helpful hints
  if (laptops.length > 0 && monitors.length > 0 && keyboards.length === 0 && mice.length === 0) {
    issues.push({
      severity: 'missing_component',
      code: 'CONSIDER_PERIPHERALS',
      title: 'Optional: External keyboard & mouse recommended',
      detail: 'Pairing a laptop with an external monitor is more ergonomic with a keyboard and mouse (plus a laptop stand).',
      productIds: [],
    });
  }

  const hardCount = issues.filter((i) => i.severity === 'hard_incompatibility').length;
  const warningCount = issues.filter((i) => i.severity === 'warning_needs_adapter').length;
  const status = hardCount > 0 ? 'incompatible' : warningCount > 0 ? 'warning' : 'compatible';

  return {
    status,
    compatible: hardCount === 0,
    hardIncompatibilities: hardCount,
    warnings: warningCount,
    issues,
    checksPassed: [...new Set(checksPassed)],
    suggestions: suggestions.slice(0, 3),
    summary:
      hardCount > 0
        ? `${hardCount} hard compatibility issue(s) detected — review suggested fixes before checkout.`
        : warningCount > 0
        ? `Compatible with ${warningCount} advisory note(s) (check cables, wattage, or ports).`
        : products.length <= 1
        ? 'Add more items to check multi-product compatibility.'
        : `All ${products.length} products passed structured compatibility checks.`,
  };
}
