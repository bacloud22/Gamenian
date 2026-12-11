function blink(){
    var f = document.getElementById('score');
    setTimeout(function() {
        f.style.display = (f.style.display == 'none' ? '' : 'none');
    }, 500);
    setTimeout(function() {
        f.style.display = (f.style.display == 'none' ? '' : 'none');
    }, 1000);
}
blink();

//Tell the library which element to use for the table
cards.init({
    table: '#card-table',
    type: STANDARD
});

//Create a new deck of cards
deck = new cards.Deck();
//By default it's in the middle of the container, put it slightly to the side
deck.x -= 150;

//cards.all contains all cards, put them all in the deck
deck.addCards(cards.all);
//No animation here, just get the deck onto the table.
deck.render({
    immediate: true
});

// lowerhand == player1, upperhand == player2
upperhand = new cards.Hand({
    faceUp: true,
    y: 60
});
lowerhand = new cards.Hand({
    faceUp: true,
    y: 340
});

// Cards played in the current round
discardPile = new cards.Hand({
    faceUp: true
});
discardPile.x += 50;

// Cards played by each player in the current round
player1 = [];
player2 = [];
scores_res = {
    player1: 0,
    player2: 0
}
lowerhandTurn = true;
roundStarter = 'lowerhand';
ongoing = false;
busy = false;

$('#deal').click(function() {
    $('#deal').hide();
    deck.deal(10, [upperhand, lowerhand], 50, function() {
        discardPile.render();
        ongoing = true;
        showTurn();
    });
});

lowerhand.click(function(card) {
    if (!lowerhandTurn || !ongoing || busy)
        return
    play(card, lowerhand, player1);
});

upperhand.click(function(card) {
    if (lowerhandTurn || !ongoing || busy)
        return
    play(card, upperhand, player2);
});

function play(card, hand, played) {
    card.owner = hand === lowerhand ? 'lowerhand' : 'upperhand';
    discardPile.addCard(card);
    discardPile.render();
    hand.render();
    played.push(card);
    lowerhandTurn = !lowerhandTurn;
    showTurn();
    if (player1.length == player2.length)
        analysePlay();
    else if (currentHand().length == 0)
        // The opponent cannot answer: final tie round
        scoreFinal();
}

function isFace(card) {
    return card.rank == 1 || card.rank > 10;
}

// Ace->1, Jack->2, Queen->3, King->4, 2->2, ..., 10->10
function value(card) {
    return isFace(card) ? (card.rank == 1 ? 1 : card.rank - 9) : card.rank;
}

function currentHand() {
    return lowerhandTurn ? lowerhand : upperhand;
}

function analysePlay() {
    p1 = new Set(player1.map(isFace));
    p2 = new Set(player2.map(isFace));
    // A round is decided when both played the same single type, or when
    // one player broke the tie by playing both types
    if ((p1.size == 1 && p2.size == 1 && p1.values().next().value == p2.values().next().value) ||
        p1.size == 2 || p2.size == 2) {
        score_refresh();
    } else if (currentHand().length == 0) {
        scoreFinal();
    }
}

// Returns 'lowerhand', 'upperhand' or undefined (equal values)
function compare(a, b, lowestWins) {
    if (a == b) return undefined;
    return (a > b) != lowestWins ? 'lowerhand' : 'upperhand';
}

function minValue(list) { return Math.min(...list.map(value)); }
function maxValue(list) { return Math.max(...list.map(value)); }

async function score_refresh() {
    p1_nums = player1.filter(c => !isFace(c));
    p2_nums = player2.filter(c => !isFace(c));
    p1_faces = player1.filter(isFace);
    p2_faces = player2.filter(isFace);
    single = player1.length == 1;
    numWin = undefined;
    faceWin = undefined;
    // Faces are never put on table: by default they go back to their owner
    destinations = new Map();
    player1.concat(player2).filter(isFace).forEach(c => destinations.set(c, c.owner));

    // Highest number wins the opponent's lowest number as score
    if (p1_nums.length && p2_nums.length) {
        numWin = compare(maxValue(p1_nums), maxValue(p2_nums), false);
        if (numWin == 'lowerhand')
            scores_res['player1'] += minValue(p2_nums);
        else if (numWin == 'upperhand')
            scores_res['player2'] += minValue(p1_nums);
    }

    if (p1_faces.length && p2_faces.length) {
        if (single) {
            // Highest face wins: the lowest face goes to the opponent hand
            faceWin = compare(value(p1_faces[0]), value(p2_faces[0]), false);
            if (faceWin) {
                destinations.set(p1_faces[0], faceWin);
                destinations.set(p2_faces[0], faceWin);
            }
        } else {
            // Lowest face wins the opponent's highest face
            faceWin = compare(minValue(p1_faces), minValue(p2_faces), true);
            loserFaces = faceWin == 'lowerhand' ? p2_faces : p1_faces;
            if (faceWin)
                destinations.set(loserFaces.find(c => value(c) == maxValue(loserFaces)), faceWin);
        }
    }

    // The round loser starts the next round
    winner = numWin || faceWin;
    if (winner)
        roundStarter = winner == 'lowerhand' ? 'upperhand' : 'lowerhand';
    else
        roundStarter = roundStarter == 'lowerhand' ? 'upperhand' : 'lowerhand';
    lowerhandTurn = roundStarter == 'lowerhand';

    player1 = [];
    player2 = [];
    showScores('');

    busy = true;
    await throwCards(destinations);
    busy = false;
    showTurn();
    if (lowerhand.length == 0 || upperhand.length == 0)
        scoreFinal();
}

async function scoreFinal() {
    ongoing = false;
    showTurn();
    // An unfinished round is a final tie round: faces go back to their owners
    destinations = new Map();
    player1.concat(player2).filter(isFace).forEach(c => destinations.set(c, c.owner));
    player1 = [];
    player2 = [];
    await throwCards(destinations);

    // Only remaining face cards are scored
    sum = hand => hand.filter(isFace).map(value).reduce((a, b) => a + b, 0);
    scores_res["player1"] += sum(lowerhand);
    scores_res["player2"] += sum(upperhand);
    if (scores_res["player1"] > scores_res["player2"])
        winner = "player 1";
    else if (scores_res["player1"] < scores_res["player2"])
        winner = "player 2";
    else
        winner = "nobody, it is a draw";
    showScores('<br>Winner is: ' + winner);
    blink();
}

function showScores(extra) {
    htmlOutput = 'Player1: ' + scores_res['player1'] + '<br>Player2: ' + scores_res['player2'] + extra;
    $('#score').fadeOut(1000, function()
    {
        $(this).html(htmlOutput).fadeIn(1000);
    });
}

// Highlights the player whose turn it is
function showTurn() {
    $('#player1').toggleClass('active', ongoing && lowerhandTurn);
    $('#player2').toggleClass('active', ongoing && !lowerhandTurn);
}

// Returns a Promise that resolves after "ms" Milliseconds
const timer = ms => new Promise(res => setTimeout(res, ms));

// Clears the table: numbers are removed, faces go to the hand in "destinations"
async function throwCards(destinations) {
    while (discardPile.length > 0) {
        const card = discardPile[discardPile.length - 1];
        discardPile.removeCard(card);
        if (!isFace(card)) {
            $(card.el).remove(); // <-- card.el is the actual DOM element, just remove that from the page.
        } else {
            discardPile.render();
            hand = destinations.get(card) == 'lowerhand' ? lowerhand : upperhand;
            hand.addCard(card);
            hand.render();
        }
        await timer(400);
    }
}
