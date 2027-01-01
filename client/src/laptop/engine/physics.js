import * as planck from "planck";
import { TerrainManager, getTerrainHeight } from "./terrain";
import { MAPS, VEHICLES } from "./config";

const FIXED_DT = 1 / 60;
const CHECKPOINT_STEP = 200;
const FUEL_CAN_STEP = 130;

export function createGameEngine(initialSettings, onCoinsEarned) {
  let settings = {
    mapId: initialSettings?.mapId || "countryside",
    vehicleId: initialSettings?.vehicleId || "jeep",
    characterId: initialSettings?.characterId || "racer",
    upgrades: {
      engine: initialSettings?.upgrades?.engine || 1,
      suspension: initialSettings?.upgrades?.suspension || 1,
      tires: initialSettings?.upgrades?.tires || 1,
      fuel: initialSettings?.upgrades?.fuel || 1,
    },
  };

  let world;
  let terrain;
  let chassis;
  let rearWheel;
  let frontWheel;
  let rearJoint;
  let frontJoint;
  let accumulator = 0;

  let allTimeBest = Number(localStorage.getItem("hc_best_distance") || 0);

  let runCoins = 0;
  let bestRunDistance = 0;
  let fuel = 100;
  let emptyFuelTimer = 0;
  let isOut = false;
  let outTitle = "";
  let outMessage = "";

  let coins = [];
  let fuelCans = [];
  let nextCoinGroupX = 16;
  let nextFuelCanX = 110;
  let nextCheckpoint = CHECKPOINT_STEP;
  let checkpointsReached = 0;
  let itemIdCounter = 1;

  let rearWheelContacts = 0;
  let frontWheelContacts = 0;
  let airTime = 0;
  let airRotation = 0;
  let flipsCount = 0;
  let popups = [];
  let pendingEvents = [];

  // Active vehicle tuning values
  let activeVehicle = VEHICLES.jeep;
  let topWheelSpeed = 26;
  let fuelBurnGas = 4.0;
  let fuelBurnIdle = 2.0;

  function pushEvent(type) {
    pendingEvents.push(type);
  }

  function addPopup(text, x, y, color = "#fde047") {
    popups.push({ text, x, y, color, life: 1.3, maxLife: 1.3 });
  }

  function addCoins(amount) {
    runCoins += amount;
    if (onCoinsEarned) onCoinsEarned(amount);
  }

  function triggerOut(title, message) {
    if (isOut) return;
    isOut = true;
    outTitle = title;
    outMessage = message;
    pushEvent("crash");
  }

  function spawnItemsAhead(carX) {
    const horizon = carX + 95;
    const mapId = settings.mapId;

    while (nextCoinGroupX < horizon) {
      let baseValue = 5;
      if (nextCoinGroupX >= 800) baseValue = 100;
      else if (nextCoinGroupX >= 350) baseValue = 25;

      for (let i = 0; i < 5; i++) {
        const cx = nextCoinGroupX + i * 2.3;
        const cy = getTerrainHeight(cx, mapId) + 1.25;
        const value = i === 2 && nextCoinGroupX > 150 ? baseValue * 5 : baseValue;
        coins.push({
          id: itemIdCounter++,
          x: cx,
          y: cy,
          value,
          collected: false,
        });
      }
      nextCoinGroupX += 22 + (nextCoinGroupX % 7);
    }

    while (nextFuelCanX < horizon) {
      fuelCans.push({
        id: itemIdCounter++,
        x: nextFuelCanX,
        y: getTerrainHeight(nextFuelCanX, mapId) + 1.1,
        collected: false,
      });
      nextFuelCanX += FUEL_CAN_STEP;
    }

    const cutoffX = carX - 35;
    if (coins.length > 60) {
      coins = coins.filter((c) => !c.collected && c.x > cutoffX);
    }
    if (fuelCans.length > 10) {
      fuelCans = fuelCans.filter((f) => !f.collected && f.x > cutoffX);
    }
  }

  function buildWorld(nextSettings) {
    if (nextSettings) {
      settings = {
        mapId: nextSettings.mapId || settings.mapId,
        vehicleId: nextSettings.vehicleId || settings.vehicleId,
        characterId: nextSettings.characterId || settings.characterId,
        upgrades: { ...settings.upgrades, ...(nextSettings.upgrades || {}) },
      };
    }

    const map = MAPS[settings.mapId] || MAPS.countryside;
    const v = VEHICLES[settings.vehicleId] || VEHICLES.jeep;
    const u = settings.upgrades;
    activeVehicle = v;

    // Apply upgrades on top of the chosen vehicle's base stats
    topWheelSpeed = v.baseSpeed + (u.engine - 1) * v.speedPerLvl;
    const rearTorque = v.rearTorqueBase + (u.engine - 1) * v.rearTorquePerLvl;
    const frontTorque = v.frontTorqueBase + (u.engine - 1) * v.frontTorquePerLvl;
    const springFreq = v.springFreqBase + (u.suspension - 1) * v.springFreqPerLvl;
    const springDamp = v.springDampBase + (u.suspension - 1) * v.springDampPerLvl;
    const wheelFriction = 1.45 + (u.tires - 1) * 0.22;

    fuelBurnGas = (4.0 - (u.fuel - 1) * 0.45) * v.fuelBurnMult;
    fuelBurnIdle = (2.0 - (u.fuel - 1) * 0.22) * v.fuelBurnMult;

    world = new planck.World({ gravity: new planck.Vec2(0, map.gravity) });
    terrain = new TerrainManager(world, map.id);
    terrain.update(0);

    const startX = 0;
    const startY = v.startY;

    chassis = world.createDynamicBody({
      position: new planck.Vec2(startX, startY),
      angularDamping: v.angularDamping + (u.suspension - 1) * 0.05,
    });

    const lowerBody = chassis.createFixture(
      new planck.Box(v.bodyHalfW, v.bodyHalfH),
      {
        density: v.bodyDensity,
        friction: 0.4,
        restitution: 0.1,
        filterGroupIndex: -1,
      }
    );
    lowerBody.setUserData("chassis");

    if (v.id === "jeep") {
      const cabin = chassis.createFixture(
        new planck.Box(0.8, 0.35, new planck.Vec2(-0.2, 0.55)),
        {
          density: 0.25,
          friction: 0.3,
          restitution: 0.1,
          filterGroupIndex: -1,
        }
      );
      cabin.setUserData("chassis");
    } else {
      // Lightweight upright rider body mass for natural bicycle balance
      const riderBox = chassis.createFixture(
        new planck.Box(0.28, 0.36, new planck.Vec2(-0.12, 0.65)),
        {
          density: 0.32,
          friction: 0.3,
          restitution: 0.1,
          filterGroupIndex: -1,
        }
      );
      riderBox.setUserData("chassis");
    }

    // Driver Head Sensor (exact match with renderer.js)
    const headSensor = chassis.createFixture(
      new planck.Circle(
        new planck.Vec2(v.headOffset.x, v.headOffset.y),
        v.headRadius
      ),
      { isSensor: true, filterGroupIndex: -1 }
    );
    headSensor.setUserData("driver-head");

    const wheelFixtureDef = {
      density: v.wheelDensity,
      friction: wheelFriction,
      restitution: 0.15,
      filterGroupIndex: -1,
    };

    rearWheel = world.createDynamicBody(
      new planck.Vec2(startX - v.wheelOffsetX, startY + v.wheelOffsetY)
    );
    const rearFix = rearWheel.createFixture(
      new planck.Circle(v.wheelRadius),
      wheelFixtureDef
    );
    rearFix.setUserData("rear-wheel");

    frontWheel = world.createDynamicBody(
      new planck.Vec2(startX + v.wheelOffsetX, startY + v.wheelOffsetY)
    );
    const frontFix = frontWheel.createFixture(
      new planck.Circle(v.wheelRadius),
      wheelFixtureDef
    );
    frontFix.setUserData("front-wheel");

    const springAxis = new planck.Vec2(0, 1);

    rearJoint = world.createJoint(
      new planck.WheelJoint(
        {
          collideConnected: false,
          enableMotor: false,
          maxMotorTorque: rearTorque,
          motorSpeed: 0,
          frequencyHz: springFreq,
          dampingRatio: springDamp,
        },
        chassis,
        rearWheel,
        rearWheel.getPosition(),
        springAxis
      )
    );

    frontJoint = world.createJoint(
      new planck.WheelJoint(
        {
          collideConnected: false,
          enableMotor: false,
          maxMotorTorque: frontTorque,
          motorSpeed: 0,
          frequencyHz: springFreq,
          dampingRatio: springDamp,
        },
        chassis,
        frontWheel,
        frontWheel.getPosition(),
        springAxis
      )
    );

    world.on("begin-contact", (contact) => {
      const a = contact.getFixtureA().getUserData();
      const b = contact.getFixtureB().getUserData();

      if (
        (a === "driver-head" && b === "ground") ||
        (b === "driver-head" && a === "ground")
      ) {
        triggerOut("DRIVER DOWN", "Your head hit the ground!");
      }

      if ((a === "rear-wheel" && b === "ground") || (b === "rear-wheel" && a === "ground")) {
        rearWheelContacts += 1;
      }
      if ((a === "front-wheel" && b === "ground") || (b === "front-wheel" && a === "ground")) {
        frontWheelContacts += 1;
      }
    });

    world.on("end-contact", (contact) => {
      const a = contact.getFixtureA().getUserData();
      const b = contact.getFixtureB().getUserData();

      if ((a === "rear-wheel" && b === "ground") || (b === "rear-wheel" && a === "ground")) {
        rearWheelContacts = Math.max(0, rearWheelContacts - 1);
      }
      if ((a === "front-wheel" && b === "ground") || (b === "front-wheel" && a === "ground")) {
        frontWheelContacts = Math.max(0, frontWheelContacts - 1);
      }
    });

    accumulator = 0;
    runCoins = 0;
    bestRunDistance = 0;
    fuel = 100;
    emptyFuelTimer = 0;
    isOut = false;
    outTitle = "";
    outMessage = "";

    coins = [];
    fuelCans = [];
    nextCoinGroupX = 16;
    nextFuelCanX = 110;
    nextCheckpoint = CHECKPOINT_STEP;
    checkpointsReached = 0;

    rearWheelContacts = 0;
    frontWheelContacts = 0;
    airTime = 0;
    airRotation = 0;
    flipsCount = 0;
    popups = [];
    pendingEvents = [];

    spawnItemsAhead(0);
  }

  buildWorld();

  function applyControls(controls) {
    if (isOut || fuel <= 0) {
      rearJoint.enableMotor(false);
      frontJoint.enableMotor(false);
      return;
    }

    const { gas, brake } = controls;
    const angularVel = chassis.getAngularVelocity();
    const airT = activeVehicle.airTorque;

    if (gas && !brake) {
      rearJoint.enableMotor(true);
      frontJoint.enableMotor(true);
      rearJoint.setMotorSpeed(-topWheelSpeed);
      frontJoint.setMotorSpeed(-topWheelSpeed);
      if (angularVel < 4.5) chassis.applyTorque(airT, true);
    } else if (brake && !gas) {
      rearJoint.enableMotor(true);
      frontJoint.enableMotor(true);
      rearJoint.setMotorSpeed(15);
      frontJoint.setMotorSpeed(15);
      if (angularVel > -4.5) chassis.applyTorque(-airT * 1.1, true);
    } else {
      rearJoint.enableMotor(false);
      frontJoint.enableMotor(false);
    }
  }

  function updateGameRules(controls) {
    const pos = chassis.getPosition();
    const vel = chassis.getLinearVelocity();

    for (const p of popups) {
      p.life -= FIXED_DT;
      p.y += 1.4 * FIXED_DT;
    }
    popups = popups.filter((p) => p.life > 0);

    if (isOut) return;

    const burnRate = controls.gas ? fuelBurnGas : fuelBurnIdle;
    fuel = Math.max(0, fuel - burnRate * FIXED_DT);

    if (fuel <= 0) {
      emptyFuelTimer += FIXED_DT;
      const speed = Math.hypot(vel.x, vel.y);
      if (emptyFuelTimer >= 3.0 || (emptyFuelTimer >= 1.2 && speed < 0.8)) {
        triggerOut("OUT OF FUEL", "You ran out of energy!");
        return;
      }
    } else {
      emptyFuelTimer = 0;
    }

    for (const c of coins) {
      if (c.collected) continue;
      if (Math.hypot(pos.x - c.x, pos.y - c.y) < 2.25) {
        c.collected = true;
        addCoins(c.value);
        addPopup(`+${c.value}`, c.x, c.y + 0.6, "#fde047");
        pushEvent("coin");
      }
    }

    for (const f of fuelCans) {
      if (f.collected) continue;
      if (Math.hypot(pos.x - f.x, pos.y - f.y) < 2.45) {
        f.collected = true;
        fuel = 100;
        emptyFuelTimer = 0;
        addPopup("FUEL FULL!", f.x, f.y + 0.9, "#4ade80");
        pushEvent("fuel");
      }
    }

    if (pos.x >= nextCheckpoint) {
      checkpointsReached += 1;
      const bonus = checkpointsReached * 500;
      addCoins(bonus);
      addPopup(`CHECKPOINT ${nextCheckpoint}m! +${bonus}`, pos.x, pos.y + 2.4, "#38bdf8");
      pushEvent("checkpoint");
      nextCheckpoint += CHECKPOINT_STEP;
    }

    const groundedWheels = rearWheelContacts + frontWheelContacts;
    if (groundedWheels === 0) {
      airTime += FIXED_DT;
      airRotation += chassis.getAngularVelocity() * FIXED_DT;

      if (airRotation >= Math.PI * 1.75) {
        airRotation -= Math.PI * 2;
        flipsCount += 1;
        addCoins(1000);
        addPopup("BACKFLIP! +1000", pos.x, pos.y + 2.2, "#f472b6");
        pushEvent("flip");
      } else if (airRotation <= -Math.PI * 1.75) {
        airRotation += Math.PI * 2;
        flipsCount += 1;
        addCoins(1000);
        addPopup("FRONTFLIP! +1000", pos.x, pos.y + 2.2, "#fb923c");
        pushEvent("flip");
      }
    } else {
      if (airTime >= 1.2) {
        const airBonus = Math.round(airTime * 100);
        addCoins(airBonus);
        addPopup(`AIR TIME +${airBonus}`, pos.x, pos.y + 1.8, "#a78bfa");
        pushEvent("coin");
      }
      airTime = 0;
      airRotation = 0;
    }

    const dist = Math.max(0, Math.floor(pos.x));
    if (dist > bestRunDistance) {
      bestRunDistance = dist;
      if (bestRunDistance > allTimeBest) {
        allTimeBest = bestRunDistance;
        localStorage.setItem("hc_best_distance", String(allTimeBest));
      }
    }
  }

  function step(dt, controls) {
    const safeDt = Math.min(dt, 0.05);
    accumulator += safeDt;

    while (accumulator >= FIXED_DT) {
      applyControls(controls);
      world.step(FIXED_DT);
      updateGameRules(controls);
      accumulator -= FIXED_DT;
    }

    const pos = chassis.getPosition();
    terrain.update(pos.x);
    spawnItemsAhead(pos.x);
  }

  function consumeEvents() {
    if (pendingEvents.length === 0) return [];
    const copy = pendingEvents;
    pendingEvents = [];
    return copy;
  }

  function getState() {
    const pos = chassis.getPosition();
    const vel = chassis.getLinearVelocity();
    const speedMs = Math.hypot(vel.x, vel.y);

    const rearMount = chassis.getWorldPoint(
      new planck.Vec2(-activeVehicle.wheelOffsetX, -0.25)
    );
    const frontMount = chassis.getWorldPoint(
      new planck.Vec2(activeVehicle.wheelOffsetX, -0.25)
    );
    const exhaustPos =
      activeVehicle.id === "jeep"
        ? chassis.getWorldPoint(new planck.Vec2(-1.95, -0.2))
        : null;

    const upcomingFuel = fuelCans.find((f) => !f.collected && f.x >= pos.x - 1);
    const nextFuelDist = upcomingFuel ? Math.max(0, Math.round(upcomingFuel.x - pos.x)) : 0;

    return {
      mapId: settings.mapId,
      vehicleId: settings.vehicleId,
      characterId: settings.characterId,
      chassis: { x: pos.x, y: pos.y, angle: chassis.getAngle() },
      rearMount: { x: rearMount.x, y: rearMount.y },
      frontMount: { x: frontMount.x, y: frontMount.y },
      exhaustPos: exhaustPos ? { x: exhaustPos.x, y: exhaustPos.y } : null,
      rearWheel: {
        x: rearWheel.getPosition().x,
        y: rearWheel.getPosition().y,
        angle: rearWheel.getAngle(),
        radius: activeVehicle.wheelRadius,
        grounded: rearWheelContacts > 0,
      },
      frontWheel: {
        x: frontWheel.getPosition().x,
        y: frontWheel.getPosition().y,
        angle: frontWheel.getAngle(),
        radius: activeVehicle.wheelRadius,
        grounded: frontWheelContacts > 0,
      },
      chunks: terrain.getChunks(),
      coins,
      fuelCans,
      popups,
      distance: Math.max(0, Math.floor(pos.x)),
      bestRunDistance,
      allTimeBest,
      runCoins,
      fuel: Math.round(fuel),
      nextFuelDist,
      nextCheckpoint,
      checkpointsReached,
      flipsCount,
      speedKmh: Math.round(speedMs * 3.6),
      isOut,
      outTitle,
      outMessage,
    };
  }

  return {
    step,
    reset: buildWorld,
    getState,
    consumeEvents,
  };
}